import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomBytes(48).toString('hex');
let mongo, directory, app, admin, contributor, viewer, models, subjects, resourceId, viewerId;
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'examprep-extensions-'));
  process.env.UPLOAD_DIR = path.join(directory, 'uploads');
  process.env.MAIL_PREVIEW_DIR = path.join(directory, 'mail');
  process.env.MAIL_MODE = 'preview';
  mongo = await MongoMemoryServer.create({ binary: { downloadDir: path.resolve('.mongodb-binaries') }, instance: { dbName: 'examprep_test_extensions' } });
  await mongoose.connect(mongo.getUri());
  models = await import('../src/models.js');
  await Promise.all([models.Feedback.init(), models.AccountToken.init(), models.Notification.init()]);
  const { seedDemo } = await import('../src/seed-data.js');
  ({ subjects } = await seedDemo());
  const { createApp } = await import('../src/app.js'); app = createApp();
  admin = request.agent(app); contributor = request.agent(app); viewer = request.agent(app);
  for (const [agent, role] of [[admin, 'admin'], [contributor, 'contributor'], [viewer, 'viewer']]) {
    const result = await agent.post('/api/auth/login').send({ email: `${role}@examprep.test`, password: 'ExamPrep123!' }).expect(200);
    if (role === 'viewer') viewerId = result.body.user.id;
  }
  await admin.post('/api/auth/reauthenticate').send({ password: 'ExamPrep123!' }).expect(200);
}, { timeout: 600000 });
after(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
  if (directory) await rm(directory, { recursive: true, force: true });
});

test('technical resource metadata, category/date/rating filters and ordering compose correctly', async () => {
  const created = await contributor.post('/api/resources').field('title', 'Python demonstration').field('description', 'A safe code example')
    .field('subject', subjects[0].id).field('clo', subjects[0].clos[0].id).field('category', 'code').field('language', 'python')
    .attach('file', Buffer.from('print("hello")'), 'example.txt').expect(201);
  resourceId = created.body.resource._id;
  assert.equal(created.body.resource.language, 'python');
  await admin.patch(`/api/admin/resources/${resourceId}`).send({ status: 'approved' }).expect(200);
  await viewer.put(`/api/resources/${resourceId}/rating`).send({ stars: 5 }).expect(200);
  const result = await viewer.get('/api/resources').query({ category: 'code', minRating: 4, sort: 'rating', from: '2020-01-01', to: '2099-01-01', q: 'Python' }).expect(200);
  assert.equal(result.body.total, 1); assert.equal(result.body.resources[0]._id, resourceId);
  await viewer.get('/api/resources').query({ minRating: 6 }).expect(400);
  await viewer.get('/api/resources').query({ from: '2026-02-30' }).expect(400);
  await viewer.get('/api/resources').query({ from: '2026-12-01', to: '2026-01-01' }).expect(400);
  await viewer.get('/api/resources').query({ sort: 'unknown' }).expect(400);
  const legacy = await models.Resource.findOne({ status: 'approved', _id: { $ne: resourceId } });
  await models.Resource.updateOne({ _id: legacy._id }, { $unset: { category: 1 } });
  const legacyNotes = await viewer.get('/api/resources').query({ category: 'notes' }).expect(200);
  assert.ok(legacyNotes.body.resources.some(row => row._id === String(legacy._id)), 'Older resources default to notes in filters as well as previews.');
});

test('feedback is unique per user, reports reach admin queue and resolution clears it', async () => {
  await viewer.put(`/api/resources/${resourceId}/feedback`).send({ kind: 'inaccurate', reason: 'Please check the example.' }).expect(200);
  await viewer.put(`/api/resources/${resourceId}/feedback`).send({ kind: 'outdated', reason: 'Use the current syllabus.' }).expect(200);
  assert.equal(await models.Feedback.countDocuments({ resource: resourceId }), 1);
  const queue = await admin.get('/api/admin/resources?status=flagged').expect(200);
  assert.ok(queue.body.resources.some(row => row._id === resourceId));
  await viewer.get(`/api/admin/resources/${resourceId}/reports`).expect(403);
  const reports = await admin.get(`/api/admin/resources/${resourceId}/reports`).expect(200);
  assert.equal(reports.body.reports[0].kind, 'outdated');
  await admin.patch(`/api/admin/resources/${resourceId}/details`).send({ resolveReports: true, recommended: true, clo: subjects[0].clos[1].id }).expect(200);
  const cleared = await admin.get('/api/admin/resources?status=flagged').expect(200);
  assert.equal(cleared.body.total, 0);
  const detail = await viewer.get(`/api/resources/${resourceId}`).expect(200);
  assert.equal(detail.body.resource.recommended, true);
  assert.equal(detail.body.resource.clo, subjects[0].clos[1].id);
});

test('analytics and notifications enforce roles and notification ownership', async () => {
  await viewer.get('/api/admin/analytics').expect(403);
  const analytics = await admin.get('/api/admin/analytics').expect(200);
  assert.ok(analytics.body.topRated.some(row => row._id === resourceId));
  const inbox = await contributor.get('/api/auth/notifications').expect(200);
  assert.ok(inbox.body.unread >= 3);
  const notification = inbox.body.notifications[0];
  await viewer.patch(`/api/auth/notifications/${notification._id}/read`).expect(404);
  await contributor.patch(`/api/auth/notifications/${notification._id}/read`).expect(200);
  assert.equal((await models.Notification.findById(notification._id)).read, true);
});

test('profile changes cannot elevate privileges and admin access updates invalidate sessions', async () => {
  const profile = await viewer.patch('/api/auth/profile').send({ name: 'Updated Student', role: 'Admin', emailVerified: true }).expect(200);
  assert.equal(profile.body.user.role, 'Viewer'); assert.equal(profile.body.user.emailVerified, false);
  const adminMe = await admin.get('/api/auth/me').expect(200);
  await admin.patch(`/api/admin/users/${adminMe.body.user.id}/access`).send({ role: 'Viewer' }).expect(409);
  await viewer.patch(`/api/admin/users/${viewerId}/access`).send({ role: 'Admin' }).expect(403);
  await admin.patch(`/api/admin/users/${viewerId}/access`).send({ suspended: true }).expect(200);
  await viewer.get('/api/auth/me').expect(403);
  await admin.patch(`/api/admin/users/${viewerId}/access`).send({ suspended: false, role: 'Contributor' }).expect(200);
  await viewer.get('/api/auth/me').expect(401);
});

test('verification and recovery use expiring single-use tokens and reset signs out old sessions', async () => {
  const { createApp } = await import('../src/app.js'); const localApp = createApp();
  const student = request.agent(localApp);
  process.env.REQUIRE_EMAIL_VERIFICATION = 'true';
  process.env.ALLOWED_EMAIL_DOMAINS = 'students.example.edu';
  try {
    await student.post('/api/auth/register').send({ name: 'Blocked Student', email: 'blocked@gmail.com', password: 'StrongPassword123!' }).expect(400);
    const registration = await student.post('/api/auth/register').send({ name: 'Verified Student', email: 'new@students.example.edu', password: 'StrongPassword123!' }).expect(201);
    assert.equal(registration.body.verificationRequired, true); assert.ok(!registration.body.user);
    await student.post('/api/auth/login').send({ email: 'new@students.example.edu', password: 'StrongPassword123!' }).expect(403);
    const messages = await readdir(process.env.MAIL_PREVIEW_DIR);
    const verification = JSON.parse(await readFile(path.join(process.env.MAIL_PREVIEW_DIR, messages[0]), 'utf8'));
    const verifyToken = verification.text.match(/#([a-f\d]{64})/)[1];
    await student.post('/api/auth/verify-email').send({ token: verifyToken }).expect(200);
    await student.post('/api/auth/verify-email').send({ token: verifyToken }).expect(400);
    await student.post('/api/auth/login').send({ email: 'new@students.example.edu', password: 'StrongPassword123!' }).expect(200);
    const unknown = await student.post('/api/auth/forgot-password').send({ email: 'absent@students.example.edu' }).expect(200);
    const known = await student.post('/api/auth/forgot-password').send({ email: 'new@students.example.edu' }).expect(200);
    assert.deepEqual(known.body, unknown.body);
    const mail = await Promise.all((await readdir(process.env.MAIL_PREVIEW_DIR)).map(async file => JSON.parse(await readFile(path.join(process.env.MAIL_PREVIEW_DIR, file), 'utf8'))));
    const resetToken = mail.find(item => item.subject.startsWith('Reset')).text.match(/#([a-f\d]{64})/)[1];
    const { createHash } = await import('node:crypto');
    const expiredToken = randomBytes(32).toString('hex');
    const registered = await models.User.findOne({ email: 'new@students.example.edu' });
    await models.AccountToken.create({ user: registered._id, hash: createHash('sha256').update(expiredToken).digest('hex'), purpose: 'reset', expiresAt: new Date(Date.now() - 1000) });
    await student.post('/api/auth/reset-password').send({ token: expiredToken, password: 'NewStrongPassword123!' }).expect(400);
    await student.post('/api/auth/reset-password').send({ token: resetToken, password: 'NewStrongPassword123!' }).expect(200);
    await student.get('/api/auth/me').expect(401);
    await student.post('/api/auth/reset-password').send({ token: resetToken, password: 'OtherPassword123!' }).expect(400);
    await student.post('/api/auth/login').send({ email: 'new@students.example.edu', password: 'StrongPassword123!' }).expect(401);
    await student.post('/api/auth/login').send({ email: 'new@students.example.edu', password: 'NewStrongPassword123!' }).expect(200);
    await student.post('/api/auth/change-password').send({ currentPassword: 'incorrect', password: 'AnotherPassword123!' }).expect(400);
    await student.post('/api/auth/change-password').send({ currentPassword: 'NewStrongPassword123!', password: 'AnotherPassword123!' }).expect(200);
    await student.get('/api/auth/me').expect(200);
  } finally { delete process.env.REQUIRE_EMAIL_VERIFICATION; delete process.env.ALLOWED_EMAIL_DOMAINS; }
});

test('archive removes public access, restore requires review, and deletion removes file and ratings', async () => {
  await admin.patch(`/api/admin/resources/${resourceId}/details`).send({ status: 'archived' }).expect(200);
  await viewer.get(`/api/resources/${resourceId}/file`).expect(401);
  const approved = await models.Resource.findById(resourceId).select('+storageName');
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: 'viewer@examprep.test', password: 'ExamPrep123!' }).expect(200);
  await agent.get(`/api/resources/${resourceId}`).expect(404);
  await agent.get(`/api/resources/${resourceId}/file`).expect(404);
  await admin.patch(`/api/admin/resources/${resourceId}/details`).send({ status: 'pending' }).expect(200);
  await admin.delete(`/api/admin/resources/${resourceId}`).expect(204);
  assert.equal(await models.Rating.countDocuments({ resource: resourceId }), 0);
  assert.equal(await models.Feedback.countDocuments({ resource: resourceId }), 0);
  assert.ok(!(await readdir(process.env.UPLOAD_DIR)).includes(approved.storageName));
});
