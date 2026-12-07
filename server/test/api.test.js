import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomBytes(48).toString('hex');
let tempDir, mongo, app, admin, viewer, contributor, models, subjects, seedDemo, samplePdf;
let uploadedId, databaseUri;

before(async () => {
  tempDir = await mkdtemp(path.join(tmpdir(), 'examprep-test-'));
  process.env.UPLOAD_DIR = path.join(tempDir, 'uploads');
  let uri = process.env.TEST_MONGODB_URI;
  if (uri) {
    const database = new URL(uri).pathname.slice(1);
    assert.match(database, /^examprep_test[a-zA-Z0-9_-]*$/, 'TEST_MONGODB_URI must name an isolated examprep_test... database.');
  } else {
    mongo = await MongoMemoryServer.create({ binary: { downloadDir: path.resolve('.mongodb-binaries') }, instance: { dbName: 'examprep_test', storageEngine: 'wiredTiger' } });
    uri = mongo.getUri();
  }
  databaseUri = uri;
  await mongoose.connect(uri);
  models = await import('../src/models.js');
  ({ seedDemo, samplePdf } = await import('../src/seed-data.js'));
  const seeded = await seedDemo(); subjects = seeded.subjects;
  const { createApp } = await import('../src/app.js'); app = createApp();
  admin = request.agent(app); viewer = request.agent(app); contributor = request.agent(app);
  for (const [agent, email] of [[admin, 'admin'], [viewer, 'viewer'], [contributor, 'contributor']]) {
    await agent.post('/api/auth/login').send({ email: `${email}@examprep.test`, password: 'ExamPrep123!' }).expect(200);
  }
  await admin.post('/api/auth/reauthenticate').send({ password: 'ExamPrep123!' }).expect(200);
}, { timeout: 600000 });

after(async () => {
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
  if (tempDir) await rm(tempDir, { recursive: true, force: true });
});

test('health confirms a real MongoDB connection', async () => {
  const response = await request(app).get('/api/health').expect(200);
  assert.equal(response.body.status, 'ok');
});

test('seed is repeatable and preserves existing data and moderation status', async () => {
  const resourceCount = await models.Resource.countDocuments();
  const users = await models.User.countDocuments();
  const second = await seedDemo();
  assert.equal(second.created, 0);
  assert.equal(await models.Resource.countDocuments(), resourceCount);
  assert.equal(await models.User.countDocuments(), users);
});

test('registration ignores a requested Admin role, hashes passwords, and sets HttpOnly cookie', async () => {
  const response = await request(app).post('/api/auth/register').send({ name: 'New Student', email: 'new@examprep.test', password: 'StrongPassword123!', role: 'Admin' }).expect(201);
  assert.equal(response.body.user.role, 'Viewer');
  assert.ok(!response.body.user.passwordHash);
  assert.match(response.headers['set-cookie'][0], /HttpOnly/i);
  assert.match(response.headers['set-cookie'][0], /SameSite=Lax/i);
  const user = await models.User.findOne({ email: 'new@examprep.test' }).select('+passwordHash');
  assert.match(user.passwordHash, /^\$2[aby]\$12\$/);
  assert.notEqual(user.passwordHash, 'StrongPassword123!');
});

test('duplicate emails, bad credentials, short passwords and cross-origin changes are rejected', async () => {
  await request(app).post('/api/auth/register').send({ name: 'Duplicate', email: 'VIEWER@examprep.test', password: 'StrongPassword123!' }).expect(409);
  await request(app).post('/api/auth/login').send({ email: 'viewer@examprep.test', password: 'WrongPassword123!' }).expect(401);
  await request(app).post('/api/auth/register').send({ name: 'Bad', email: 'invalid', password: 'short' }).expect(400);
  await request(app).post('/api/auth/register').send({ name: 'Bad', email: 'bad@examprep.test', password: 'short' }).expect(400);
  await viewer.post('/api/auth/logout').set('Origin', 'https://untrusted.example').expect(403);
});

test('unauthenticated callers cannot list, upload, rate, or download', async () => {
  const resource = await models.Resource.findOne({ status: 'approved' });
  await request(app).get('/api/resources').expect(401);
  await request(app).post('/api/resources').expect(401);
  await request(app).put(`/api/resources/${resource.id}/rating`).send({ stars: 5 }).expect(401);
  await request(app).get(`/api/resources/${resource.id}/file?download=1`).expect(401);
});

test('Viewer cannot upload or access any Admin endpoint', async () => {
  await viewer.post('/api/resources').expect(403);
  await viewer.get('/api/admin/users').expect(403);
  await viewer.post('/api/admin/subjects').send({ code: 'BAD', name: 'Bad Subject' }).expect(403);
  await contributor.get('/api/admin/resources').expect(403);
});

test('approved discovery filters by keyword, subject, and subject-specific CLO', async () => {
  const all = await viewer.get('/api/resources').expect(200);
  assert.equal(all.body.total, 4);
  assert.ok(all.body.resources.every(resource => resource.status === 'approved' && !resource.storageName));
  const filtered = await viewer.get('/api/resources').query({ q: 'elicitation', subject: subjects[0].id, clo: subjects[0].clos[1].id }).expect(200);
  assert.equal(filtered.body.total, 1);
  assert.match(filtered.body.resources[0].title, /elicitation/i);
  await viewer.get('/api/resources').query({ subject: 'invalid' }).expect(400);
  const literal = await viewer.get('/api/resources').query({ q: '.*' }).expect(200);
  assert.equal(literal.body.total, 0);
});

function uploadFile(agent, buffer, filename = 'revision.txt', mime = 'text/plain', subject = subjects[0], clo = subjects[0].clos[0]) {
  return agent.post('/api/resources').field('title', 'Test revision notes').field('description', 'A real test contribution').field('subject', subject.id).field('clo', clo.id).attach('file', buffer, { filename, contentType: mime });
}

test('Contributor uploads a private pending resource and cannot force approval', async () => {
  const response = await uploadFile(contributor, Buffer.from('Useful revision material\n')).field('status', 'approved').expect(201);
  uploadedId = response.body.resource._id;
  assert.equal(response.body.resource.status, 'pending');
  assert.equal(response.body.resource.subject._id, subjects[0].id);
  await viewer.get(`/api/resources/${uploadedId}`).expect(404);
  await viewer.get(`/api/resources/${uploadedId}/file`).expect(404);
  await contributor.get(`/api/resources/${uploadedId}/file?download=1`).expect(403);
  await contributor.patch(`/api/admin/resources/${uploadedId}`).send({ status: 'approved' }).expect(403);
  const mine = await contributor.get('/api/resources/mine').expect(200);
  assert.ok(mine.body.resources.some(resource => resource._id === uploadedId));
});

test('Admin can preview pending bytes, approve, and make original bytes downloadable', async () => {
  const pending = await admin.get(`/api/resources/${uploadedId}/file`).expect(200);
  assert.equal(pending.text, 'Useful revision material\n');
  await admin.patch(`/api/admin/resources/${uploadedId}`).send({ status: 'approved' }).expect(200);
  const download = await viewer.get(`/api/resources/${uploadedId}/file?download=1`).expect(200);
  assert.equal(download.text, 'Useful revision material\n');
  assert.match(download.headers['content-disposition'], /^attachment/);
  assert.match(download.headers['cache-control'], /no-store/);
  await admin.patch(`/api/admin/resources/${uploadedId}`).send({ status: 'rejected', reason: 'A stale decision' }).expect(409);
});

test('rating updates replace the same student rating and aggregates stay correct', async () => {
  await viewer.put(`/api/resources/${uploadedId}/rating`).send({ stars: 5 }).expect(200);
  const updated = await viewer.put(`/api/resources/${uploadedId}/rating`).send({ stars: 3 }).expect(200);
  assert.equal(updated.body.resource.myRating, 3);
  assert.equal(updated.body.resource.ratingCount, 1);
  assert.equal(updated.body.resource.averageRating, 3);
  await contributor.put(`/api/resources/${uploadedId}/rating`).send({ stars: 5 }).expect(200);
  const detail = await viewer.get(`/api/resources/${uploadedId}`).expect(200);
  assert.equal(detail.body.resource.averageRating, 4);
  assert.equal(detail.body.resource.ratingCount, 2);
  assert.equal(await models.Rating.countDocuments({ resource: uploadedId }), 2);
  await viewer.put(`/api/resources/${uploadedId}/rating`).send({ stars: 0 }).expect(400);
  await viewer.put(`/api/resources/${uploadedId}/rating`).send({ stars: 2.5 }).expect(400);
  await viewer.put(`/api/resources/${uploadedId}/rating`).send({ stars: '5' }).expect(400);
});

test('rejection requires feedback and hides files from students', async () => {
  const response = await uploadFile(contributor, Buffer.from('Needs improvement')).expect(201);
  const id = response.body.resource._id;
  await admin.patch(`/api/admin/resources/${id}`).send({ status: 'rejected' }).expect(400);
  await admin.patch(`/api/admin/resources/${id}`).send({ status: 'rejected', reason: 'Please correct the definitions.' }).expect(200);
  const detail = await contributor.get(`/api/resources/${id}`).expect(200);
  assert.equal(detail.body.resource.rejectionReason, 'Please correct the definitions.');
  await viewer.get(`/api/resources/${id}/file?download=1`).expect(404);
  await contributor.get(`/api/resources/${id}/file`).expect(403);
  await viewer.put(`/api/resources/${id}/rating`).send({ stars: 5 }).expect(404);
});

test('subject/CLO mismatches, empty files, binary TXT, and spoofed file formats are rejected', async () => {
  await uploadFile(contributor, Buffer.from('text'), 'notes.txt', 'text/plain', subjects[0], subjects[1].clos[0]).expect(400);
  await uploadFile(contributor, Buffer.alloc(0)).expect(400);
  await uploadFile(contributor, Buffer.from([0, 1, 2])).expect(400);
  await uploadFile(contributor, Buffer.from('fake PDF'), 'fake.pdf', 'application/pdf').expect(400);
  await uploadFile(contributor, Buffer.from('script'), 'script.html', 'text/html').expect(400);
  await uploadFile(contributor, Buffer.from('text'), 'notes.txt', 'application/pdf').expect(400);
});

test('PDF, PNG, JPEG and TXT are accepted after content validation', async () => {
  const png = readFileSync(new URL('./fixtures/sample.png', import.meta.url));
  const jpg = readFileSync(new URL('./fixtures/sample.jpeg', import.meta.url));
  await uploadFile(contributor, samplePdf(), 'notes.pdf', 'application/pdf').expect(201);
  await uploadFile(contributor, png, 'diagram.png', 'image/png').expect(201);
  await uploadFile(contributor, jpg, 'diagram.jpeg', 'image/jpeg').expect(201);
  await uploadFile(contributor, Buffer.from('Plain UTF-8 notes ✓'), 'notes.txt', 'text/plain').expect(201);
});

test('uploads above 25 MB are rejected by the server', async () => {
  await uploadFile(contributor, Buffer.alloc(25 * 1024 * 1024 + 1, 'a')).expect(413);
});

test('Admins manage subjects and CLOs and cannot delete taxonomy in use', async () => {
  const added = await admin.post('/api/admin/subjects').send({ code: 'TEST-101', name: 'Test Subject' }).expect(201);
  const subjectId = added.body.subject._id;
  const cloAdded = await admin.post(`/api/admin/subjects/${subjectId}/clos`).send({ code: 'CLO-1', description: 'Explain the test concepts.' }).expect(201);
  const cloId = cloAdded.body.subject.clos[0]._id;
  await admin.post(`/api/admin/subjects/${subjectId}/clos`).send({ code: 'clo-1', description: 'Duplicate outcome.' }).expect(409);
  await admin.put(`/api/admin/subjects/${subjectId}`).send({ code: 'TEST-102', name: 'Updated Subject' }).expect(200);
  await admin.put(`/api/admin/subjects/${subjectId}/clos/${cloId}`).send({ code: 'CLO-A', description: 'Apply the updated concepts.' }).expect(200);
  await admin.delete(`/api/admin/subjects/${subjectId}/clos/${cloId}`).expect(204);
  await admin.delete(`/api/admin/subjects/${subjectId}`).expect(204);
  await admin.delete(`/api/admin/subjects/${subjects[0].id}`).expect(409);
  await admin.delete(`/api/admin/subjects/${subjects[0].id}/clos/${subjects[0].clos[0].id}`).expect(409);
});

test('Admin promotion takes effect for an existing session; callers cannot grant Admin', async () => {
  const student = await models.User.findOne({ email: 'new@examprep.test' });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: student.email, password: 'StrongPassword123!' }).expect(200);
  await agent.post('/api/resources').expect(403);
  await admin.patch(`/api/admin/users/${student.id}/promote`).send({ role: 'Admin' }).expect(200);
  const me = await agent.get('/api/auth/me').expect(200);
  assert.equal(me.body.user.role, 'Contributor');
  await uploadFile(agent, Buffer.from('A promoted student contribution')).expect(201);
  await admin.patch(`/api/admin/users/${student.id}/promote`).expect(409);
});

test('file format filtering combines with discovery filters and rejects unsupported formats', async () => {
  const result = await viewer.get('/api/resources').query({ type: 'pdf', subject: subjects[0].id }).expect(200);
  assert.ok(result.body.total > 0);
  assert.ok(result.body.resources.every(row => row.mimeType === 'application/pdf' && row.subject._id === subjects[0].id));
  const empty = await viewer.get('/api/resources').query({ type: 'png', q: 'elicitation' }).expect(200);
  assert.equal(empty.body.total, 0);
  await viewer.get('/api/resources').query({ type: 'exe' }).expect(400);
  await viewer.get('/api/resources').query({ type: 'toString' }).expect(400);
});

test('only owners can revise rejected submissions; corrected files require a fresh review', async () => {
  const created = await uploadFile(contributor, Buffer.from('Old notes')).expect(201);
  const resourceId = created.body.resource._id;
  const resubmit = agent => agent.put('/api/resources/' + resourceId + '/resubmit')
    .field('title', 'Corrected revision notes').field('description', 'Definitions corrected')
    .field('subject', subjects[0].id).field('clo', subjects[0].clos[0].id);
  await resubmit(contributor).attach('file', Buffer.from('Corrected notes'), 'corrected.txt').expect(409);
  await admin.patch('/api/admin/resources/' + resourceId).send({ status: 'rejected', reason: 'Correct the definitions.' }).expect(200);
  const old = await models.Resource.findById(resourceId).select('+storageName');
  await resubmit(viewer).expect(403);
  await resubmit(admin).attach('file', Buffer.from('Other person'), 'other.txt').expect(404);
  await resubmit(contributor).expect(400);
  assert.equal((await models.Resource.findById(resourceId)).status, 'rejected');
  const results = await Promise.all([1, 2].map(() => resubmit(contributor).attach('file', Buffer.from('Corrected notes'), 'corrected.txt')));
  assert.equal(results.filter(row => row.status === 200).length, 1);
  assert.ok(results.some(row => [409, 429].includes(row.status)), 'A competing resubmission is rejected by the upload lease or status check.');
  const updated = results.find(row => row.status === 200).body.resource;
  assert.equal(updated.status, 'pending');
  assert.equal(updated.title, 'Corrected revision notes');
  assert.equal(updated.rejectionReason, '');
  assert.ok(!updated.reviewedBy && !updated.reviewedAt && !updated.storageName);
  const files = await readdir(process.env.UPLOAD_DIR);
  assert.ok(!files.includes(old.storageName), 'Replaced file is removed');
  await viewer.get('/api/resources/' + resourceId).expect(404);
  await contributor.get('/api/resources/' + resourceId + '/file').expect(403);
  const preview = await admin.get('/api/resources/' + resourceId + '/file').expect(200);
  assert.equal(preview.text, 'Corrected notes');
  await admin.patch('/api/admin/resources/' + resourceId).send({ status: 'approved' }).expect(200);
  const approved = await viewer.get('/api/resources/' + resourceId + '/file').expect(200);
  assert.equal(approved.text, 'Corrected notes');
});

test('records and original files survive reconnection and a local MongoDB process restart', async () => {
  await mongoose.disconnect();
  if (mongo) {
    await mongo.stop({ doCleanup: false, force: false });
    await mongo.start(true);
  }
  await mongoose.connect(databaseUri);
  const result = await viewer.get(`/api/resources/${uploadedId}`).expect(200);
  assert.equal(result.body.resource.title, 'Test revision notes');
  assert.equal(result.body.resource.ratingCount, 2);
  const file = await viewer.get(`/api/resources/${uploadedId}/file?download=1`).expect(200);
  assert.equal(file.text, 'Useful revision material\n');
});

test('logout removes the browser session', async () => {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: 'viewer@examprep.test', password: 'ExamPrep123!' }).expect(200);
  await agent.post('/api/auth/logout').expect(204);
  await agent.get('/api/auth/me').expect(401);
});
