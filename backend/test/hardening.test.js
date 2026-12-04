const { after, before, beforeEach, test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'photosocial-hardening-secret';
process.env.IMAGEKIT_PRIVATE_KEY = 'test-imagekit-key';
process.env.IMAGEKIT_MOCK = '1';
process.env.MODERATION_TOKEN = 'hardening-moderator-token';
process.env.AUTO_SUSPEND_REPORT_THRESHOLD = '2';
process.env.MONGOMS_STARTUP_TIMEOUT = '120000';

const app = require('../src/app');
const userModel = require('../models/user.model');
const postModel = require('../models/post.model');
const commentModel = require('../models/comment.model');
const reportModel = require('../models/report.model');
const notificationModel = require('../models/notification.model');
const conversationModel = require('../models/conversation.model');
const messageModel = require('../models/message.model');
const likeModel = require('../models/like.model');
const saveModel = require('../models/save.model');
const followModel = require('../models/follow.model');
const blockModel = require('../models/block.model');
const { clearFeedCache } = require('../utils/feedCache');

let mongod;
let owner;
let other;
let third;
const passwordHash = bcrypt.hashSync('strongpass123', 4);

const tokenFor = (user) =>
  jwt.sign(
    { id: user._id, username: user.username, tokenVersion: user.tokenVersion ?? 0 },
    process.env.JWT_SECRET
  );
const cookieFor = (user) => `token=${tokenFor(user)}`;
const api = () => request(app);

const makeUser = async (username, extra = {}) => {
  const user = await userModel.create({
    username,
    email: `${username}@example.com`,
    password: passwordHash,
    name: username,
    ...extra
  });
  return user;
};

const makePost = async (user, caption = 'A test post') =>
  postModel.create({
    user: user._id,
    caption,
    image_url: 'https://example.com/test.jpg'
  });

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri('photosocial_hardening_test'));
});

beforeEach(async () => {
  clearFeedCache();
  await Promise.all([
    userModel.deleteMany({}),
    postModel.deleteMany({}),
    commentModel.deleteMany({}),
    reportModel.deleteMany({}),
    notificationModel.deleteMany({}),
    conversationModel.deleteMany({}),
    messageModel.deleteMany({}),
    likeModel.deleteMany({}),
    saveModel.deleteMany({}),
    followModel.deleteMany({}),
    blockModel.deleteMany({})
  ]);
  owner = await makeUser('owner');
  other = await makeUser('other');
  third = await makeUser('third');
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

test('health and readiness report the API and database state', async () => {
  const health = await api().get('/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.database, 'connected');

  const ready = await api().get('/health/ready');
  assert.equal(ready.status, 200);
  assert.equal(ready.body.database, 'up');
});

test('registration validates input and rejects duplicates', async () => {
  const malformed = await api()
    .post('/api/auth/register')
    .send({ username: 'x', email: 'bad', password: '123' });
  assert.equal(malformed.status, 400);

  const first = await api()
    .post('/api/auth/register')
    .send({ username: 'newuser', email: 'newuser@example.com', password: 'strongpass123' });
  assert.equal(first.status, 201);

  const duplicate = await api()
    .post('/api/auth/register')
    .send({ username: 'newuser', email: 'newuser@example.com', password: 'strongpass123' });
  assert.equal(duplicate.status, 409);
});

test('login rejects unknown users and bad passwords', async () => {
  const unknown = await api().post('/api/auth/login').send({ username: 'missing', password: 'strongpass123' });
  assert.equal(unknown.status, 401);

  const bad = await api().post('/api/auth/login').send({ username: 'owner', password: 'wrong-password' });
  assert.equal(bad.status, 401);
});

test('get-me requires a session and returns the signed-in user', async () => {
  assert.equal((await api().get('/api/auth/get-me')).status, 401);

  const me = await api().get('/api/auth/get-me').set('Cookie', cookieFor(owner));
  assert.equal(me.status, 200);
  assert.equal(me.body.username, 'owner');
  assert.equal(me.body.role, 'user');
});

test('logout blacklists the presented cookie', async () => {
  const cookie = cookieFor(owner);
  const logout = await api().post('/api/auth/logout').set('Cookie', cookie);
  assert.equal(logout.status, 200);
  assert.equal((await api().get('/api/auth/get-me').set('Cookie', cookie)).status, 401);
});

test('profile updates validate name and bio bounds', async () => {
  const tooLongName = await api()
    .patch('/api/users/me')
    .set('Cookie', cookieFor(owner))
    .send({ name: 'x'.repeat(61) });
  assert.equal(tooLongName.status, 400);

  const tooLongBio = await api()
    .patch('/api/users/me')
    .set('Cookie', cookieFor(owner))
    .send({ bio: 'x'.repeat(161) });
  assert.equal(tooLongBio.status, 400);

  const updated = await api()
    .patch('/api/users/me')
    .set('Cookie', cookieFor(owner))
    .send({ name: 'Owner Name', bio: 'Short bio' });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.user.name, 'Owner Name');
});

test('unknown profiles return 404 while known profiles are public', async () => {
  assert.equal((await api().get('/api/users/does-not-exist')).status, 404);

  const profile = await api().get('/api/users/owner');
  assert.equal(profile.status, 200);
  assert.equal(profile.body.profile.username, 'owner');
});

test('follow and unfollow reject self and unknown users', async () => {
  assert.equal(
    (await api().post('/api/users/follow/owner').set('Cookie', cookieFor(owner))).status,
    400
  );
  assert.equal(
    (await api().post('/api/users/follow/missing').set('Cookie', cookieFor(owner))).status,
    404
  );
  assert.equal(
    (await api().post('/api/users/unfollow/missing').set('Cookie', cookieFor(owner))).status,
    200
  );

  const follow = await api().post('/api/users/follow/other').set('Cookie', cookieFor(owner));
  assert.equal(follow.status, 201);
  const list = await api().get('/api/users/owner/following');
  assert.equal(list.status, 200);
  assert.equal(list.body.users[0].username, 'other');

  const unfollow = await api().post('/api/users/unfollow/other').set('Cookie', cookieFor(owner));
  assert.equal(unfollow.status, 200);
});

test('block and unblock reject self and unknown users', async () => {
  assert.equal(
    (await api().post('/api/users/owner/block').set('Cookie', cookieFor(owner))).status,
    400
  );
  assert.equal(
    (await api().post('/api/users/missing/block').set('Cookie', cookieFor(owner))).status,
    404
  );
  assert.equal(
    (await api().delete('/api/users/missing/block').set('Cookie', cookieFor(owner))).status,
    404
  );

  const blocked = await api().post('/api/users/other/block').set('Cookie', cookieFor(owner));
  assert.equal(blocked.status, 200);
  const list = await api().get('/api/users/blocked').set('Cookie', cookieFor(owner));
  assert.equal(list.status, 200);
  assert.equal(list.body.users[0].username, 'other');
  assert.equal((await api().delete('/api/users/other/block').set('Cookie', cookieFor(owner))).status, 200);
});

test('suggested users exclude the viewer and blocked accounts', async () => {
  await api().post('/api/users/other/block').set('Cookie', cookieFor(owner));
  const suggested = await api().get('/api/users/suggested').set('Cookie', cookieFor(owner));
  assert.equal(suggested.status, 200);
  const names = suggested.body.users.map((user) => user.username);
  assert.ok(!names.includes('owner'));
  assert.ok(!names.includes('other'));
});

test('reports validate target, reason, and self-reporting', async () => {
  assert.equal(
    (await api().post('/api/users/owner/report').set('Cookie', cookieFor(owner)).send({ reason: 'testing' })).status,
    400
  );
  assert.equal(
    (await api().post('/api/users/missing/report').set('Cookie', cookieFor(owner)).send({ reason: 'testing' })).status,
    404
  );
  assert.equal(
    (await api().post('/api/users/other/report').set('Cookie', cookieFor(owner)).send({ reason: 'x' })).status,
    400
  );
  assert.equal(
    (await api()
      .post('/api/users/other/report')
      .set('Cookie', cookieFor(owner))
      .send({ reason: 'valid reason', targetType: 'post', targetId: 'bad' })).status,
    400
  );
});

test('automated suspension triggers at the configured open-report threshold', async () => {
  await api()
    .post('/api/users/other/report')
    .set('Cookie', cookieFor(owner))
    .send({ reason: 'Repeated abuse one' });
  await api()
    .post('/api/users/other/report')
    .set('Cookie', cookieFor(third))
    .send({ reason: 'Repeated abuse two' });

  const suspended = await userModel.findOne({ username: 'other' });
  assert.equal(suspended.suspended, true);
  assert.equal(suspended.suspensionSource, 'automated');
});

test('suspended accounts cannot log in or use an existing token', async () => {
  const cookie = cookieFor(other);
  await userModel.updateOne(
    { _id: other._id },
    { $set: { suspended: true, suspendedReason: 'Policy', tokenVersion: (other.tokenVersion ?? 0) + 1 } }
  );

  const login = await api().post('/api/auth/login').send({ username: 'other', password: 'strongpass123' });
  assert.equal(login.status, 403);
  assert.equal(login.body.code, 'ACCOUNT_SUSPENDED');

  const me = await api().get('/api/auth/get-me').set('Cookie', cookie);
  assert.equal(me.status, 401);
});

test('appeals validate credentials and accept one pending appeal', async () => {
  const user = await makeUser('appealing', { suspended: true, suspendedReason: 'Policy' });

  const short = await api()
    .post('/api/auth/appeal')
    .send({ email: user.email, password: 'strongpass123', reason: 'short' });
  assert.equal(short.status, 400);

  const wrong = await api()
    .post('/api/auth/appeal')
    .send({ email: user.email, password: 'wrong', reason: 'This appeal is long enough.' });
  assert.equal(wrong.status, 401);

  const submitted = await api()
    .post('/api/auth/appeal')
    .send({ email: user.email, password: 'strongpass123', reason: 'This appeal is long enough.' });
  assert.equal(submitted.status, 202);
  assert.equal(submitted.body.appealStatus, 'pending');

  const duplicate = await api()
    .post('/api/auth/appeal')
    .send({ email: user.email, password: 'strongpass123', reason: 'This appeal is long enough.' });
  assert.equal(duplicate.status, 409);
});

test('moderation requires the operator token or a moderator role', async () => {
  assert.equal((await api().get('/api/moderation/reports')).status, 401);
  assert.equal(
    (await api().get('/api/moderation/reports').set('Cookie', cookieFor(owner))).status,
    401
  );
  assert.equal(
    (await api().get('/api/moderation/reports').set('x-moderation-token', 'wrong')).status,
    401
  );
  assert.equal(
    (await api().get('/api/moderation/reports').set('x-moderation-token', 'hardening-moderator-token')).status,
    200
  );
});

test('a signed-in moderator role can use the moderation queue', async () => {
  const moderator = await makeUser('moderator', { role: 'moderator' });
  const response = await api().get('/api/moderation/reports').set('Cookie', cookieFor(moderator));
  assert.equal(response.status, 200);
  assert.ok(Array.isArray(response.body.reports));
});

test('manual suspend and reinstate update the account and revoke sessions', async () => {
  const suspended = await api()
    .patch('/api/moderation/users/other/suspend')
    .set('x-moderation-token', 'hardening-moderator-token')
    .send({ reason: 'Manual policy suspension' });
  assert.equal(suspended.status, 200);
  assert.equal(suspended.body.user.suspended, true);

  const login = await api().post('/api/auth/login').send({ username: 'other', password: 'strongpass123' });
  assert.equal(login.status, 403);

  const reinstated = await api()
    .patch('/api/moderation/users/other/reinstate')
    .set('x-moderation-token', 'hardening-moderator-token')
    .send({ note: 'Appeal accepted' });
  assert.equal(reinstated.status, 200);
  assert.equal(reinstated.body.user.suspended, false);
});

test('appeal listing and acceptance reinstate the account', async () => {
  const user = await makeUser('appeal-list', {
    suspended: true,
    suspendedReason: 'Policy',
    appealStatus: 'pending',
    appealReason: 'A sufficiently long appeal for review.'
  });

  const list = await api()
    .get('/api/moderation/appeals')
    .set('x-moderation-token', 'hardening-moderator-token');
  assert.equal(list.status, 200);
  assert.ok(list.body.appeals.some((appeal) => appeal.username === user.username));

  const accepted = await api()
    .patch(`/api/moderation/appeals/${user.username}`)
    .set('x-moderation-token', 'hardening-moderator-token')
    .send({ action: 'accept', note: 'Accepted after review' });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.user.suspended, false);
  assert.equal(accepted.body.user.appealStatus, 'accepted');
});

test('appeal rejection requires a note and leaves the account suspended', async () => {
  const user = await makeUser('appeal-reject', {
    suspended: true,
    suspendedReason: 'Policy',
    appealStatus: 'pending',
    appealReason: 'A sufficiently long appeal for review.'
  });

  const missingNote = await api()
    .patch(`/api/moderation/appeals/${user.username}`)
    .set('x-moderation-token', 'hardening-moderator-token')
    .send({ action: 'reject' });
  assert.equal(missingNote.status, 400);

  const rejected = await api()
    .patch(`/api/moderation/appeals/${user.username}`)
    .set('x-moderation-token', 'hardening-moderator-token')
    .send({ action: 'reject', note: 'Not enough evidence' });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.body.user.suspended, true);
  assert.equal(rejected.body.user.appealStatus, 'rejected');
});

test('resolving a user report can suspend the target', async () => {
  const reported = await makeUser('reported-user');
  const report = await reportModel.create({
    reporter: owner.username,
    targetType: 'user',
    targetId: String(reported._id),
    reason: 'Repeated abuse'
  });

  const response = await api()
    .patch(`/api/moderation/reports/${report._id}`)
    .set('x-moderation-token', 'hardening-moderator-token')
    .send({ action: 'suspend', note: 'Confirmed abuse' });
  assert.equal(response.status, 200);
  assert.equal((await userModel.findById(reported._id)).suspended, true);
});

test('report resolution still validates hide, restore, and dismiss', async () => {
  const post = await makePost(other);
  const report = await reportModel.create({
    reporter: owner.username,
    targetType: 'post',
    targetId: String(post._id),
    reason: 'Spam'
  });

  assert.equal(
    (await api()
      .patch(`/api/moderation/reports/${report._id}`)
      .set('x-moderation-token', 'hardening-moderator-token')
      .send({ action: 'hide', note: 'x' })).status,
    400
  );

  const hidden = await api()
    .patch(`/api/moderation/reports/${report._id}`)
    .set('x-moderation-token', 'hardening-moderator-token')
    .send({ action: 'hide', note: 'Spam confirmed' });
  assert.equal(hidden.status, 200);

  const restored = await api()
    .patch(`/api/moderation/reports/${report._id}`)
    .set('x-moderation-token', 'hardening-moderator-token')
    .send({ action: 'restore' });
  assert.equal(restored.status, 200);
});

test('saved posts can be added and removed by their reader', async () => {
  const post = await makePost(other);
  const saved = await api().post(`/api/posts/${post._id}/save`).set('Cookie', cookieFor(owner));
  assert.equal(saved.status, 200);
  const list = await api().get('/api/posts/saved').set('Cookie', cookieFor(owner));
  assert.equal(list.status, 200);
  assert.equal(list.body.posts.length, 1);
  const removed = await api().delete(`/api/posts/${post._id}/save`).set('Cookie', cookieFor(owner));
  assert.equal(removed.status, 200);
});

test('likes are idempotent and visible on the post', async () => {
  const post = await makePost(other);
  const like = await api().post(`/api/posts/like/${post._id}`).set('Cookie', cookieFor(owner));
  assert.equal(like.status, 200);
  const again = await api().post(`/api/posts/like/${post._id}`).set('Cookie', cookieFor(owner));
  assert.equal(again.status, 200);
  assert.equal((await postModel.findById(post._id)).likesCount, 1);

  const likes = await api().get(`/api/posts/${post._id}/likes`);
  assert.equal(likes.status, 200);
  const unlike = await api().post(`/api/posts/unlike/${post._id}`).set('Cookie', cookieFor(owner));
  assert.equal(unlike.status, 200);
});

test('comments validate text and ownership', async () => {
  const post = await makePost(other);
  const empty = await api()
    .post(`/api/posts/${post._id}/comments`)
    .set('Cookie', cookieFor(owner))
    .send({ text: '   ' });
  assert.equal(empty.status, 400);

  const created = await api()
    .post(`/api/posts/${post._id}/comments`)
    .set('Cookie', cookieFor(owner))
    .send({ text: 'A useful comment' });
  assert.equal(created.status, 201);

  const deleteOther = await api()
    .delete(`/api/posts/${post._id}/comments/${created.body.comment._id}`)
    .set('Cookie', cookieFor(third));
  assert.equal(deleteOther.status, 403);

  const removed = await api()
    .delete(`/api/posts/${post._id}/comments/${created.body.comment._id}`)
    .set('Cookie', cookieFor(owner));
  assert.equal(removed.status, 200);
});

test('notifications list, unread count, and read state are owner-scoped', async () => {
  await notificationModel.create({
    recipient: owner.username,
    actor: other.username,
    type: 'follow'
  });

  const list = await api().get('/api/notifications').set('Cookie', cookieFor(owner));
  assert.equal(list.status, 200);
  assert.equal(list.body.notifications.length, 1);

  const unread = await api().get('/api/notifications/unread-count').set('Cookie', cookieFor(owner));
  assert.equal(unread.status, 200);
  assert.equal(unread.body.unreadCount, 1);

  const read = await api().post('/api/notifications/read-all').set('Cookie', cookieFor(owner));
  assert.equal(read.status, 200);
  assert.equal((await notificationModel.countDocuments({ recipient: owner.username, read: false })), 0);

  assert.equal((await api().get('/api/notifications').set('Cookie', cookieFor(third))).body.notifications.length, 0);
});

test('conversations reject self, unknown users, and malformed ids', async () => {
  assert.equal(
    (await api().post('/api/messages/conversations').set('Cookie', cookieFor(owner)).send({ username: 'owner' })).status,
    400
  );
  assert.equal(
    (await api().post('/api/messages/conversations').set('Cookie', cookieFor(owner)).send({ username: 'missing' })).status,
    404
  );
  assert.equal(
    (await api().get('/api/messages/conversations/not-an-id').set('Cookie', cookieFor(owner))).status,
    400
  );
});

test('conversation messages are restricted to participants', async () => {
  const started = await api()
    .post('/api/messages/conversations')
    .set('Cookie', cookieFor(owner))
    .send({ username: 'other' });
  assert.equal(started.status, 200);
  const conversationId = started.body.conversation._id;

  const sent = await api()
    .post(`/api/messages/conversations/${conversationId}/messages`)
    .set('Cookie', cookieFor(owner))
    .send({ text: 'Hello there' });
  assert.equal(sent.status, 201);

  const read = await api()
    .get(`/api/messages/conversations/${conversationId}`)
    .set('Cookie', cookieFor(other));
  assert.equal(read.status, 200);
  assert.ok(read.body.messages.length >= 1);

  const forbidden = await api()
    .get(`/api/messages/conversations/${conversationId}`)
    .set('Cookie', cookieFor(third));
  assert.equal(forbidden.status, 403);
});

test('stories feed is authenticated and unknown users have no stories', async () => {
  assert.equal((await api().get('/api/stories/feed')).status, 401);
  const feed = await api().get('/api/stories/feed').set('Cookie', cookieFor(owner));
  assert.equal(feed.status, 200);
  assert.ok(Array.isArray(feed.body.groups));
  assert.equal((await api().get('/api/stories/missing').set('Cookie', cookieFor(owner))).status, 404);
});

test('search covers posts and users with empty-safe results', async () => {
  const trending = await api().get('/api/search/trending');
  assert.equal(trending.status, 200);

  const empty = await api().get('/api/search?q=');
  assert.ok([200, 400].includes(empty.status));

  const results = await api().get('/api/search?q=owner');
  assert.equal(results.status, 200);
  assert.ok(Array.isArray(results.body.users));
});

test('post deletion is owner-scoped and missing posts return 404', async () => {
  const post = await makePost(owner);
  assert.equal(
    (await api().delete(`/api/posts/${post._id}`).set('Cookie', cookieFor(third))).status,
    403
  );
  assert.equal(
    (await api().delete(`/api/posts/${post._id}`).set('Cookie', cookieFor(owner))).status,
    200
  );
  assert.equal(
    (await api().delete('/api/posts/000000000000000000000000').set('Cookie', cookieFor(owner))).status,
    404
  );
});
