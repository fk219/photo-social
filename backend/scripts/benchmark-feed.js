process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'feed-benchmark-secret';
process.env.IMAGEKIT_PRIVATE_KEY = process.env.IMAGEKIT_PRIVATE_KEY || 'benchmark-key';
process.env.MONGOMS_STARTUP_TIMEOUT = '180000';

const { performance } = require('node:perf_hooks');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const USER_COUNT = Number(process.env.FEED_USERS || 200);
const POST_COUNT = Number(process.env.FEED_POSTS || 2000);
const LIKE_COUNT = Number(process.env.FEED_LIKES || POST_COUNT);
const COMMENT_COUNT = Number(process.env.FEED_COMMENTS || 1000);
const FOLLOWERS = Number(process.env.FEED_FOLLOWERS || 50);

const run = async () => {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri('photosocial_feed_bench'));

  const userModel = require('../models/user.model');
  const postModel = require('../models/post.model');
  const likeModel = require('../models/like.model');
  const commentModel = require('../models/comment.model');
  const followModel = require('../models/follow.model');
  const { fetchPostsPage } = require('../utils/postFeed');

  const users = await userModel.insertMany(
    Array.from({ length: USER_COUNT }, (_, index) => ({
      username: `bench${index}`,
      email: `bench${index}@example.com`,
      password: `bench-password-${index}`,
      name: `Bench ${index}`,
    }))
  );

  const posts = await postModel.insertMany(
    Array.from({ length: POST_COUNT }, (_, index) => ({
      caption: `benchmark post ${index} #photo`,
      image_url: `https://ik.mock.local/bench-${index}.jpg`,
      user: users[index % users.length]._id,
      likesCount: index % 40,
      commentsCount: index % 7,
    }))
  );

  await likeModel.insertMany(
    Array.from({ length: LIKE_COUNT }, (_, index) => ({
      post: posts[index % posts.length]._id,
      user: users[index % users.length].username,
    }))
  );

  await commentModel.insertMany(
    Array.from({ length: COMMENT_COUNT }, (_, index) => ({
      post: posts[index % posts.length]._id,
      user: users[(index + 7) % users.length].username,
      text: `benchmark comment ${index}`,
      parent: null,
    }))
  );

  const viewers = users.slice(0, FOLLOWERS);
  await followModel.insertMany(
    viewers.flatMap((viewer, index) =>
      users.slice(0, 120).map((author, authorIndex) => ({
        follower: viewer.username,
        followee: author.username,
        status: 'approved',
      })).filter((_, authorIndex) => (authorIndex + index) % 2 === 0)
    )
  );

  const measure = async (label, runPage) => {
    const latencies = [];
    let cursor = null;
    let rows = 0;

    for (let page = 0; page < 20; page += 1) {
      const started = performance.now();
      const result = await runPage(cursor);
      latencies.push(performance.now() - started);
      rows += result.posts.length;
      cursor = result.nextCursor;
      if (!cursor) break;
    }

    const sorted = latencies.sort((left, right) => left - right);
    const percentile = (fraction) => {
      const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1);
      return sorted[Math.max(0, index)];
    };

    return {
      label,
      pages: latencies.length,
      posts: rows,
      latencyMs: {
        p50: Number(percentile(0.5).toFixed(2)),
        p95: Number(percentile(0.95).toFixed(2)),
        max: Number(sorted[sorted.length - 1].toFixed(2)),
        mean: Number((latencies.reduce((sum, value) => sum + value, 0) / latencies.length).toFixed(2)),
      },
      postsPerSecond: Math.round((rows / latencies.reduce((sum, value) => sum + value, 0)) * 1000)
    };
  };

  const publicPage = await measure('public first 20 pages', (cursor) =>
    fetchPostsPage({ cursor, limit: 20, includeRecentComments: true })
  );

  const following = await measure('following first 20 pages', (cursor) =>
    fetchPostsPage({
      match: { user: { $in: users.slice(0, 120).map((user) => user._id) } },
      cursor,
      limit: 20,
      viewerUsername: viewers[0].username,
      includeRecentComments: true
    })
  );

  console.log(
    JSON.stringify(
      {
        seed: {
          users: USER_COUNT,
          posts: POST_COUNT,
          likes: LIKE_COUNT,
          comments: COMMENT_COUNT,
          follows: await followModel.countDocuments()
        },
        publicPage,
        following,
        heapUsedMb: Number((process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1))
      },
      null,
      2
    )
  );

  await mongoose.disconnect();
  await mongod.stop();
};

run().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect().catch(() => undefined);
  process.exitCode = 1;
});
