const { after, before, beforeEach, test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'photosocial-test-secret';
process.env.IMAGEKIT_PRIVATE_KEY = 'test-imagekit-key';
process.env.IMAGEKIT_MOCK = '1';
process.env.MONGOMS_STARTUP_TIMEOUT = '120000';

const app = require('../src/app');
const userModel = require('../models/user.model');
const postModel = require('../models/post.model');
const commentModel = require('../models/comment.model');
const reportModel = require('../models/report.model');
const likeModel = require('../models/like.model');
const saveModel = require('../models/save.model');
const followModel = require('../models/follow.model');
const blockModel = require('../models/block.model');
const notificationModel = require('../models/notification.model');
const { clearFeedCache } = require('../utils/feedCache');

let mongod;

const register = async (username, name = username) => {
  const response = await request(app)
    .post('/api/auth/register')
    .send({
      username,
      email: `${username}@example.com`,
      password: 'strongpass123',
      name,
    });
  assert.equal(response.status, 201);
  return response.headers['set-cookie'][0].split(';')[0];
};

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri('photosocial_test'));
});

beforeEach(async () => {
  clearFeedCache();
  await Promise.all([
    userModel.deleteMany({}),
    postModel.deleteMany({}),
    commentModel.deleteMany({}),
    reportModel.deleteMany({}),
    likeModel.deleteMany({}),
    saveModel.deleteMany({}),
    followModel.deleteMany({}),
    blockModel.deleteMany({}),
    notificationModel.deleteMany({}),
  ]);
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

test('health endpoint reports a live API and database', async () => {
  const res = await request(app).get('/health');

  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.database, 'connected');
});

test('guest explore feed is public and returns a posts array', async () => {
  const res = await request(app).get('/api/posts/feed?scope=all&limit=5');

  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.posts));
});

test('following feed requires a signed-in member', async () => {
  const res = await request(app).get('/api/posts/feed?scope=following');

  assert.equal(res.status, 401);
});

test('registration validates its inputs', async () => {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ username: 'alice', email: 'alice@example.com' });

  assert.equal(res.status, 400);
});

test('a member can register, log in and load their profile', async () => {
  const register = await request(app)
    .post('/api/auth/register')
    .send({
      username: 'alice',
      email: 'alice@example.com',
      password: 'strongpass123',
      name: 'Alice',
    });

  assert.equal(register.status, 201);
  assert.equal(register.body.user.username, 'alice');

  const duplicate = await request(app)
    .post('/api/auth/register')
    .send({
      username: 'alice',
      email: 'alice@example.com',
      password: 'strongpass123',
    });

  assert.equal(duplicate.status, 409);

  const wrongPassword = await request(app)
    .post('/api/auth/login')
    .send({ username: 'alice', password: 'wrong-password' });

  assert.equal(wrongPassword.status, 401);

  const login = await request(app)
    .post('/api/auth/login')
    .send({ username: 'alice', password: 'strongpass123' });

  assert.equal(login.status, 200);

  const profile = await request(app).get('/api/users/alice');

  assert.equal(profile.status, 200);
  assert.equal(profile.body.profile.username, 'alice');
});

test('creating a post requires authentication', async () => {
  const res = await request(app)
    .post('/api/posts')
    .send({ caption: 'No cookie, no post.' });

  assert.equal(res.status, 401);
});

test('search is public and returns the expected collections', async () => {
  const res = await request(app).get('/api/search?q=alice');

  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.users));
  assert.ok(Array.isArray(res.body.posts));
  assert.ok(Array.isArray(res.body.tags));
});

test('feed pages are cursor-stable and do not repeat posts', async () => {
  await register('bob');
  const bob = await userModel.findOne({ username: 'bob' }).lean();

  for (let index = 0; index < 5; index += 1) {
    await postModel.create({
      caption: `paged post ${index}`,
      image_url: `https://ik.mock.local/paged-${index}.jpg`,
      user: bob._id,
    });
  }

  const first = await request(app).get('/api/posts/feed?scope=all&limit=2');
  assert.equal(first.status, 200);
  assert.equal(first.body.posts.length, 2);
  assert.ok(first.body.nextCursor);

  const second = await request(app).get(
    `/api/posts/feed?scope=all&limit=2&cursor=${first.body.nextCursor}`
  );
  assert.equal(second.status, 200);
  assert.equal(second.body.posts.length, 2);

  const firstIds = new Set(first.body.posts.map((post) => post._id));
  assert.ok(second.body.posts.every((post) => !firstIds.has(post._id)));
});

test('moderation hides a reported post from feeds, search and direct reads', async () => {
  const aliceCookie = await register('alice');
  await register('bob');
  const bob = await userModel.findOne({ username: 'bob' }).lean();
  const post = await postModel.create({
    caption: 'reported-caption',
    image_url: 'https://ik.mock.local/reported.jpg',
    user: bob._id,
  });

  const report = await request(app)
    .post('/api/users/bob/report')
    .set('Cookie', aliceCookie)
    .send({
      targetType: 'post',
      targetId: String(post._id),
      reason: 'Spam in the caption',
    });
  assert.equal(report.status, 201);

  const denied = await request(app).get('/api/moderation/reports');
  assert.equal(denied.status, 401);

  const queue = await request(app)
    .get('/api/moderation/reports')
    .set('x-moderation-token', 'demo-moderator-key');
  assert.equal(queue.status, 200);
  assert.equal(queue.body.reports.length, 1);
  assert.equal(queue.body.reports[0].target.caption, 'reported-caption');

  const hidden = await request(app)
    .patch(`/api/moderation/reports/${queue.body.reports[0].id}`)
    .set('x-moderation-token', 'demo-moderator-key')
    .send({ action: 'hide', note: 'Confirmed spam' });
  assert.equal(hidden.status, 200);
  assert.equal(hidden.body.report.status, 'resolved');

  const feed = await request(app).get('/api/posts/feed?scope=all&limit=10');
  assert.ok(feed.body.posts.every((item) => item._id !== String(post._id)));

  const direct = await request(app).get(`/api/posts/${post._id}`);
  assert.equal(direct.status, 404);

  const search = await request(app).get('/api/search?q=reported-caption&type=posts');
  assert.equal(search.status, 200);
  assert.equal(search.body.posts.length, 0);

  const stats = await request(app)
    .get('/api/moderation/stats')
    .set('x-moderation-token', 'demo-moderator-key');
  assert.equal(stats.body.status.resolved, 1);

  const restored = await request(app)
    .patch(`/api/moderation/reports/${queue.body.reports[0].id}`)
    .set('x-moderation-token', 'demo-moderator-key')
    .send({ action: 'restore', note: 'Appeal accepted' });
  assert.equal(restored.status, 200);

  const visible = await request(app).get(`/api/posts/${post._id}`);
  assert.equal(visible.status, 200);
});

test('hiding a comment removes it from the thread and decrements the post count', async () => {
  const aliceCookie = await register('alice');
  await register('bob');
  const bob = await userModel.findOne({ username: 'bob' }).lean();
  const post = await postModel.create({
    caption: 'comment target',
    image_url: 'https://ik.mock.local/comment-target.jpg',
    user: bob._id,
  });

  const comment = await request(app)
    .post(`/api/posts/${post._id}/comments`)
    .set('Cookie', aliceCookie)
    .send({ text: 'abusive-comment' });
  assert.equal(comment.status, 201);

  const report = await request(app)
    .post('/api/users/bob/report')
    .set('Cookie', aliceCookie)
    .send({
      targetType: 'comment',
      targetId: comment.body.comment._id,
      reason: 'Harassment in a comment',
    });
  assert.equal(report.status, 201);

  const queue = await request(app)
    .get('/api/moderation/reports?targetType=comment')
    .set('x-moderation-token', 'demo-moderator-key');
  const reportId = queue.body.reports[0].id;

  await request(app)
    .patch(`/api/moderation/reports/${reportId}`)
    .set('x-moderation-token', 'demo-moderator-key')
    .send({ action: 'hide', note: 'Confirmed harassment' })
    .expect(200);

  const thread = await request(app).get(`/api/posts/${post._id}/comments`);
  assert.equal(thread.body.comments.length, 0);

  const stored = await postModel.findById(post._id).lean();
  assert.equal(stored.commentsCount, 0);
});

test('blocking an author removes their posts from the viewer feed and search', async () => {
  const aliceCookie = await register('alice');
  await register('bob');
  const bob = await userModel.findOne({ username: 'bob' }).lean();
  const post = await postModel.create({
    caption: 'blocked-author-post',
    image_url: 'https://ik.mock.local/blocked.jpg',
    user: bob._id,
  });

  const blocked = await request(app)
    .post('/api/users/bob/block')
    .set('Cookie', aliceCookie);
  assert.equal(blocked.status, 200);

  const feed = await request(app)
    .get('/api/posts/feed?scope=following')
    .set('Cookie', aliceCookie);
  assert.ok(feed.body.posts.every((item) => item._id !== String(post._id)));

  const direct = await request(app)
    .get(`/api/posts/${post._id}`)
    .set('Cookie', aliceCookie);
  assert.equal(direct.status, 404);

  const search = await request(app)
    .get('/api/search?q=blocked-author-post&type=posts')
    .set('Cookie', aliceCookie);
  assert.equal(search.body.posts.length, 0);
});
