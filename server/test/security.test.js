import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomBytes(48).toString('hex');
let mongo, directory, app, models, config, passwordHash, admin, adminUser, contributor, contributorUser, viewer, subject, resource;
const password = 'AuditPassword123!';
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'examprep-security-'));
  process.env.UPLOAD_DIR = path.join(directory, 'uploads');
  process.env.MAIL_PREVIEW_DIR = path.join(directory, 'mail');
  process.env.MAIL_MODE = 'preview';
  mongo = await MongoMemoryServer.create({ binary: { downloadDir: path.resolve('.mongodb-binaries') }, instance: { dbName: 'examprep_test_security' } });
  await mongoose.connect(mongo.getUri());
  models = await import('../src/models.js');
  await Promise.all(Object.values(models).filter(value => typeof value?.init === 'function').map(model => model.init()));
  ({ config } = await import('../src/config.js'));
  passwordHash = await bcrypt.hash(password, 12);
  const { createApp } = await import('../src/app.js'); app = createApp();
  const created = await Promise.all(['Admin', 'Contributor', 'Viewer'].map(role => models.User.create({ name: `Audit ${role}`, email: `${role.toLowerCase()}@audit.test`, role, passwordHash })));
  [adminUser, contributorUser] = created;
  [admin, contributor, viewer] = await Promise.all(created.map(user => login(user)));
  subject = await models.Subject.create({ name: 'Security subject', code: 'SEC-101', clos: [{ code: 'CLO-1', description: 'Apply security checks.' }] });
  resource = await models.Resource.create(fixture({ uploader: contributorUser._id }));
}, { timeout: 600000 });
after(async () => {
  await mongoose.disconnect(); if (mongo) await mongo.stop();
  if (directory) await rm(directory, { recursive: true, force: true });
});
async function login(user, userPassword = password) {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: user.email, password: userPassword }).expect(200);
  return agent;
}
async function freshUser(role = 'Viewer') {
  return models.User.create({ name: 'Security test account', email: `${randomBytes(6).toString('hex')}@audit.test`, role, passwordHash });
}
function fixture(changes = {}) {
  return { title: 'Security resource', subject: subject._id, clo: subject.clos[0]._id, uploader: contributorUser._id,
    storageName: randomBytes(8).toString('hex') + '.txt', originalName: 'audit.txt', mimeType: 'text/plain', size: 1, status: 'approved', ...changes };
}
function submit(agent, buffer = Buffer.from('Test notes'), resourceId = null) {
  const operation = resourceId ? agent.put(`/api/resources/${resourceId}/resubmit`) : agent.post('/api/resources');
  return operation.field('title', 'Security upload').field('subject', String(subject._id)).field('clo', String(subject.clos[0]._id)).attach('file', buffer, 'audit.txt');
}

test('logout revokes copied cookies and other sessions, while a stale logout cannot revoke a newer login', async () => {
  const user = await freshUser();
  const result = await request(app).post('/api/auth/login').send({ email: user.email, password }).expect(200);
  const copied = result.headers['set-cookie'][0].split(';')[0];
  const other = await login(user);
  await request(app).post('/api/auth/logout').set('Cookie', copied).expect(204);
  await request(app).get('/api/auth/me').set('Cookie', copied).expect(401);
  await other.get('/api/auth/me').expect(401);
  const newer = await login(user);
  await request(app).post('/api/auth/logout').set('Cookie', copied).expect(204);
  await newer.get('/api/auth/me').expect(200);
  await request(app).post('/api/auth/logout').set('Cookie', 'examprep_session=invalid').expect(204);
});

test('legacy accounts without a stored session version are also revoked on logout', async () => {
  const user = await freshUser();
  await models.User.updateOne({ _id: user._id }, { $unset: { sessionVersion: 1 } });
  const result = await request(app).post('/api/auth/login').send({ email: user.email, password }).expect(200);
  const cookie = result.headers['set-cookie'][0].split(';')[0];
  await request(app).post('/api/auth/logout').set('Cookie', cookie).expect(204);
  await request(app).get('/api/auth/me').set('Cookie', cookie).expect(401);
});

test('Admin writes require a recent correct password; expired/future confirmations and self-demotion are rejected', async () => {
  const target = await freshUser();
  await admin.patch(`/api/admin/users/${target._id}/access`).send({ role: 'Contributor' }).expect(428);
  assert.equal((await models.User.findById(target._id)).role, 'Viewer');
  await admin.post('/api/auth/reauthenticate').send({ password: 'wrong' }).expect(401);
  await viewer.post('/api/auth/reauthenticate').send({ password }).expect(403);
  await admin.post('/api/auth/reauthenticate').send({ password }).expect(200);
  await admin.patch(`/api/admin/users/${target._id}/access`).send({ role: 'Contributor' }).expect(200);
  await admin.patch(`/api/admin/users/${String(adminUser._id).toUpperCase()}/access`).send({ role: 'Viewer' }).expect(409);
  for (const confirmedAt of [Math.floor(Date.now() / 1000) - 601, Math.floor(Date.now() / 1000) + 60]) {
    const token = jwt.sign({ version: 0, confirmedAt }, process.env.JWT_SECRET, { subject: String(adminUser._id), expiresIn: '8h', algorithm: 'HS256' });
    await request(app).patch(`/api/admin/users/${target._id}/access`).set('Cookie', `examprep_session=${token}`).send({ role: 'Admin' }).expect(428);
  }
});

test('security events are Admin-only and contain no passwords or tokens', async () => {
  await viewer.get('/api/admin/security-events').expect(403);
  const result = await admin.get('/api/admin/security-events').expect(200);
  assert.ok(result.body.events.some(event => event.action === 'admin-confirmation' && event.outcome === 'denied'));
  assert.ok(result.body.events.some(event => event.action.includes('/access')));
  const json = JSON.stringify(result.body.events);
  assert.ok(!json.includes(password)); assert.ok(!json.includes('passwordHash')); assert.ok(!json.includes('examprep_session'));
});

test('concurrent repeated feedback and ratings do not multiply notifications or reopen resolved reports', async () => {
  const url = `/api/resources/${resource._id}`;
  await Promise.all(Array.from({ length: 3 }, () => viewer.put(`${url}/feedback`).send({ kind: 'inaccurate', reason: 'Please check this example.' }).expect(200)));
  assert.equal(await models.Feedback.countDocuments({ resource: resource._id }), 1);
  assert.equal(await models.Notification.countDocuments({ resource: resource._id }), 1);
  await models.Feedback.updateOne({ resource: resource._id }, { $set: { resolved: true } });
  await viewer.put(`${url}/feedback`).send({ kind: 'inaccurate', reason: 'Please check this example.' }).expect(200);
  assert.equal((await models.Feedback.findOne({ resource: resource._id })).resolved, true);
  await viewer.put(`${url}/feedback`).send({ kind: 'outdated', reason: 'New syllabus issue.' }).expect(200);
  assert.equal((await models.Feedback.findOne({ resource: resource._id })).resolved, false);
  assert.equal(await models.Notification.countDocuments({ resource: resource._id }), 1);
  await Promise.all(Array.from({ length: 3 }, () => viewer.put(`${url}/rating`).send({ stars: 5 }).expect(200)));
  assert.equal(await models.Rating.countDocuments({ resource: resource._id }), 1);
  assert.equal(await models.Notification.countDocuments({ resource: resource._id }), 2);
  await viewer.put(`${url}/rating`).send({ stars: 4 }).expect(200);
  assert.equal((await models.Rating.findOne({ resource: resource._id })).stars, 4);
  assert.equal(await models.Notification.countDocuments({ resource: resource._id }), 2);
});

test('account counters are atomic and feedback requests return a retry delay after the limit', async () => {
  const { takeBudget } = await import('../src/security.js');
  const key = randomBytes(8).toString('hex');
  const results = await Promise.all(Array.from({ length: 10 }, () => takeBudget('atomic-test', key, 3, 60000)));
  assert.equal(results.filter(result => result.allowed).length, 3);
  const agent = await login(await freshUser());
  for (let i = 0; i < 20; i++) await agent.put(`/api/resources/${resource._id}/feedback`).send({ kind: 'helpful' }).expect(200);
  const blocked = await agent.put(`/api/resources/${resource._id}/feedback`).send({ kind: 'helpful' }).expect(429);
  assert.ok(Number(blocked.headers['retry-after']) > 0);
});

test('login throttling is tied to the account, not client-supplied forwarding headers', async () => {
  const email = 'missing@audit.test';
  for (let i = 0; i < 15; i++) await request(app).post('/api/auth/login').set('X-Forwarded-For', `192.0.2.${i + 1}`).send({ email, password }).expect(401);
  const blocked = await request(app).post('/api/auth/login').set('X-Forwarded-For', '198.51.100.1').send({ email: email.toUpperCase(), password }).expect(429);
  assert.ok(Number(blocked.headers['retry-after']) > 0);
});

test('recovery requests have recipient limits and repeated requests send only one email per cooldown', async () => {
  const user = await freshUser();
  const previous = (await readdir(process.env.MAIL_PREVIEW_DIR).catch(() => [])).length;
  for (let i = 0; i < 5; i++) await request(app).post('/api/auth/forgot-password').send({ email: user.email }).expect(200);
  assert.equal((await readdir(process.env.MAIL_PREVIEW_DIR)).length - previous, 1);
  await request(app).post('/api/auth/forgot-password').send({ email: user.email }).expect(429);
});

test('account byte and file quotas reject uploads before persistence, including the exact size boundary', async () => {
  const { uploadPolicy } = await import('../src/upload-security.js');
  const user = await freshUser('Contributor'), agent = await login(user);
  const large = await models.Resource.create(fixture({ uploader: user._id, size: uploadPolicy.bytesPerAccount }));
  await submit(agent).expect(413);
  await models.Resource.updateOne({ _id: large._id }, { $set: { size: uploadPolicy.bytesPerAccount - 1 } });
  await submit(agent, Buffer.from('ab')).expect(413);
  await models.Resource.deleteOne({ _id: large._id });
  await models.Resource.insertMany(Array.from({ length: uploadPolicy.filesPerAccount }, () => fixture({ uploader: user._id })));
  await submit(agent).expect(413);
  assert.equal(await models.Resource.countDocuments({ uploader: user._id }), uploadPolicy.filesPerAccount);
});

test('upload leases reject another request from the same account and expire safely after a crash', async () => {
  const user = await freshUser('Contributor'), agent = await login(user);
  await models.UploadLease.create({ _id: String(user._id), owner: 'other-process', expiresAt: new Date(Date.now() + 60000) });
  await submit(agent).expect(429);
  await models.UploadLease.updateOne({ _id: String(user._id) }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  await submit(agent).expect(201);
  assert.equal(await models.UploadLease.countDocuments({ _id: String(user._id) }), 0);
});

test('a rejected file can be replaced at the byte quota without double-counting its old bytes', async () => {
  const { uploadPolicy } = await import('../src/upload-security.js');
  const user = await freshUser('Contributor'), agent = await login(user);
  const uploaded = await submit(agent).expect(201);
  const resourceId = uploaded.body.resource._id;
  await models.Resource.updateOne({ _id: resourceId }, { $set: { status: 'rejected', size: uploadPolicy.bytesPerAccount } });
  await submit(agent, Buffer.from('Replacement'), resourceId).expect(200);
  assert.equal((await models.Resource.findById(resourceId)).size, 11);
});

test('global upload concurrency is bounded and slots are released', async () => {
  const { beginUpload, uploadPolicy } = await import('../src/upload-security.js');
  const held = [];
  const enter = async user => {
    const req = { user, params: {} }, res = new EventEmitter();
    res.set = () => res;
    const error = await new Promise(resolve => beginUpload(req, res, resolve));
    return { req, error };
  };
  try {
    for (let i = 0; i < uploadPolicy.simultaneous; i++) {
      const entry = await enter(await freshUser('Contributor')); assert.ok(!entry.error); held.push(entry);
    }
    const blocked = await enter(await freshUser('Contributor')); assert.equal(blocked.error.status, 429);
  } finally { await Promise.all(held.map(entry => entry.req.releaseUpload())); }
  const resumed = await enter(await freshUser('Contributor')); assert.ok(!resumed.error); await resumed.req.releaseUpload();
});

test('production rejects the known demo Admin password', async () => {
  const user = await freshUser('Admin');
  await models.User.updateOne({ _id: user._id }, { $set: { passwordHash: await bcrypt.hash('ExamPrep123!', 12) } });
  const oldProduction = config.production;
  try {
    config.production = true;
    await request(app).post('/api/auth/login').send({ email: user.email, password: 'ExamPrep123!' }).expect(403);
  } finally { config.production = oldProduction; }
});
