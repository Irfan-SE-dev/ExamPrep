import { Router } from 'express';
import { authenticate, requireRole, requireRecentAdminConfirmation } from './auth.js';
import { Resource, Subject, User, Rating, Feedback, Notification, SecurityEvent, publicUser } from './models.js';
import { budgetLimit } from './security.js';
import { removeFile } from './files.js';
import { fail, id, text } from './helpers.js';
import { paginatedResources, presentResources, populateResource } from './resources.js';

export const adminRouter = Router();
adminRouter.use(authenticate, requireRole('Admin'));
adminRouter.use(budgetLimit('admin-requests', 120, 60000));
adminRouter.use(async (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const event = await SecurityEvent.create({ actor: req.user._id, action: `${req.method} ${req.path}`, target: req.path, outcome: 'attempt' });
  res.once('finish', () => SecurityEvent.updateOne({ _id: event._id }, { $set: { outcome: res.statusCode < 400 ? 'allowed' : 'denied', status: res.statusCode } }).catch(error => console.error('Security event update failed:', error.message)));
  next();
});
adminRouter.use(requireRecentAdminConfirmation);

adminRouter.get('/security-events', async (req, res) => {
  const events = await SecurityEvent.find().sort({ createdAt: -1, _id: -1 }).limit(100).populate('actor', 'name');
  res.json({ events });
});

adminRouter.get('/resources', async (req, res) => {
  const status = req.query.status || 'pending';
  if (status === 'flagged') {
    const ids = await Feedback.distinct('resource', { kind: { $in: ['inaccurate', 'outdated'] }, resolved: false });
    return paginatedResources(req, res, { _id: { $in: ids } });
  }
  if (!['pending', 'approved', 'rejected', 'archived'].includes(status)) fail(400, 'Invalid resource status.');
  return paginatedResources(req, res, { status });
});

adminRouter.patch('/resources/:id', async (req, res) => {
  if (!['approved', 'rejected'].includes(req.body.status)) fail(400, 'Choose approved or rejected.');
  const reason = req.body.status === 'rejected' ? text(req.body.reason, 'Rejection reason', 3, 500) : '';
  const doc = await Resource.findOneAndUpdate({ _id: id(req.params.id, 'resource'), status: 'pending' }, {
    $set: { status: req.body.status, rejectionReason: reason, reviewedBy: req.user._id, reviewedAt: new Date() },
  }, { new: true, runValidators: true });
  if (!doc) fail(409, 'This resource is missing or has already been reviewed. Refresh the queue.');
  const populated = await populateResource(Resource.findById(doc._id));
  await Notification.create({ user: doc.uploader, resource: doc._id, message: `Your resource “${doc.title}” was ${doc.status}.${reason ? ` Feedback: ${reason}` : ''}` });
  res.json({ resource: (await presentResources([populated], req.user._id))[0] });
});

adminRouter.get('/resources/:id/reports', async (req, res) => {
  const reports = await Feedback.find({ resource: id(req.params.id), kind: { $in: ['inaccurate', 'outdated'] }, resolved: false }).populate('user', 'name').sort({ createdAt: -1 }).limit(100);
  res.json({ reports });
});

adminRouter.patch('/resources/:id/details', async (req, res) => {
  const resource = await Resource.findById(id(req.params.id));
  if (!resource) fail(404, 'Resource not found.');
  if (req.body.clo || req.body.subject) {
    const subject = await Subject.findById(id(req.body.subject || String(resource.subject), 'subject'));
    const clo = id(req.body.clo || String(resource.clo), 'CLO');
    if (!subject?.clos.id(clo)) fail(400, 'Choose a CLO belonging to the selected subject.');
    resource.subject = subject._id; resource.clo = clo;
  }
  if (req.body.recommended !== undefined) {
    if (typeof req.body.recommended !== 'boolean') fail(400, 'Recommended must be true or false.');
    resource.recommended = req.body.recommended;
  }
  if (req.body.status !== undefined) {
    if (!['archived', 'pending'].includes(req.body.status)) fail(400, 'Choose archive or return to review.');
    resource.status = req.body.status; resource.recommended = false;
  }
  await resource.save();
  if (req.body.resolveReports === true) await Feedback.updateMany({ resource: resource._id }, { $set: { resolved: true } });
  await Notification.create({ user: resource.uploader, resource: resource._id, message: `An administrator updated “${resource.title}”. Current status: ${resource.status}.` });
  res.json({ resource });
});

adminRouter.delete('/resources/:id', async (req, res) => {
  const resource = await Resource.findOneAndDelete({ _id: id(req.params.id) }).select('+storageName');
  if (!resource) fail(404, 'Resource not found.');
  await Promise.all([removeFile(resource.storageName), Rating.deleteMany({ resource: resource._id }), Feedback.deleteMany({ resource: resource._id })]);
  await Notification.create({ user: resource.uploader, message: `An administrator removed your resource “${resource.title}”.` });
  res.status(204).end();
});

adminRouter.get('/analytics', async (req, res) => {
  const [resources, users, bySubject, topRated, flags, recentUsers] = await Promise.all([
    Resource.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Resource.aggregate([{ $group: { _id: '$subject', count: { $sum: 1 } } }, { $lookup: { from: Subject.collection.name, localField: '_id', foreignField: '_id', as: 'subject' } }, { $project: { count: 1, name: { $arrayElemAt: ['$subject.name', 0] } } }]),
    Rating.aggregate([{ $group: { _id: '$resource', average: { $avg: '$stars' }, count: { $sum: 1 } } }, { $lookup: { from: Resource.collection.name, localField: '_id', foreignField: '_id', as: 'resource' } }, { $unwind: '$resource' }, { $match: { 'resource.status': 'approved' } }, { $sort: { average: -1, count: -1, _id: 1 } }, { $limit: 10 }, { $project: { average: 1, count: 1, title: '$resource.title', clo: '$resource.clo' } }]),
    Feedback.countDocuments({ kind: { $in: ['inaccurate', 'outdated'] }, resolved: false }),
    User.countDocuments({ suspended: { $ne: true } }),
  ]);
  res.json({ resources, users, bySubject, topRated, unresolvedReports: flags, enabledAccounts: recentUsers });
});

adminRouter.patch('/users/:id/access', async (req, res) => {
  const userId = id(req.params.id, 'user');
  if (userId.toLowerCase() === String(req.user._id)) fail(409, 'You cannot change your own admin access.');
  const changes = {};
  if (req.body.role !== undefined) {
    if (!['Viewer', 'Contributor', 'Admin'].includes(req.body.role)) fail(400, 'Invalid role.');
    changes.role = req.body.role;
  }
  if (req.body.suspended !== undefined) {
    if (typeof req.body.suspended !== 'boolean') fail(400, 'Suspended must be true or false.');
    changes.suspended = req.body.suspended;
  }
  if (!Object.keys(changes).length) fail(400, 'Choose a role or suspension change.');
  const user = await User.findByIdAndUpdate(userId, { $set: changes, $inc: { sessionVersion: 1 } }, { new: true, runValidators: true });
  if (!user) fail(404, 'User not found.');
  await Notification.create({ user: user._id, message: `Your access was updated. Role: ${user.role}. Account: ${user.suspended ? 'suspended' : 'enabled'}.` });
  res.json({ user: publicUser(user) });
});

adminRouter.get('/users', async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const [users, total] = await Promise.all([
    User.find().sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20),
    User.countDocuments(),
  ]);
  res.json({ users: users.map(publicUser), total, page, pages: Math.ceil(total / 20) });
});

adminRouter.patch('/users/:id/promote', async (req, res) => {
  const user = await User.findOneAndUpdate({ _id: id(req.params.id, 'user'), role: 'Viewer' }, { $set: { role: 'Contributor' } }, { new: true });
  if (!user) fail(409, 'Only an existing Viewer can be promoted to Contributor.');
  res.json({ user: publicUser(user) });
});

function subjectFields(body) {
  const code = text(body.code, 'Subject code', 2, 20).toUpperCase();
  if (!/^[A-Z0-9 -]+$/.test(code)) fail(400, 'Subject code can contain letters, numbers, spaces, and hyphens.');
  return { name: text(body.name, 'Subject name', 2, 100), code };
}
const cloFields = body => ({ code: text(body.code, 'CLO code', 1, 20).toUpperCase(), description: text(body.description, 'CLO description', 3, 300) });
async function findSubject(req) {
  const subject = await Subject.findById(id(req.params.id, 'subject'));
  if (!subject) fail(404, 'Subject not found.');
  return subject;
}

adminRouter.post('/subjects', async (req, res) => {
  res.status(201).json({ subject: await Subject.create(subjectFields(req.body)) });
});
adminRouter.put('/subjects/:id', async (req, res) => {
  const subject = await findSubject(req);
  Object.assign(subject, subjectFields(req.body));
  await subject.save();
  res.json({ subject });
});
adminRouter.delete('/subjects/:id', async (req, res) => {
  const subject = await findSubject(req);
  if (await Resource.exists({ subject: subject._id })) fail(409, 'This subject is used by a resource and cannot be deleted.');
  await subject.deleteOne();
  res.status(204).end();
});
adminRouter.post('/subjects/:id/clos', async (req, res) => {
  const subject = await findSubject(req);
  const clo = cloFields(req.body);
  if (subject.clos.some(row => row.code.toUpperCase() === clo.code)) fail(409, 'This CLO code already exists in this subject.');
  subject.clos.push(clo);
  await subject.save();
  res.status(201).json({ subject });
});
adminRouter.put('/subjects/:id/clos/:cloId', async (req, res) => {
  const subject = await findSubject(req);
  const clo = subject.clos.id(id(req.params.cloId, 'CLO'));
  if (!clo) fail(404, 'CLO not found.');
  const fields = cloFields(req.body);
  if (subject.clos.some(row => String(row._id) !== String(clo._id) && row.code.toUpperCase() === fields.code)) fail(409, 'This CLO code already exists.');
  Object.assign(clo, fields);
  await subject.save();
  res.json({ subject });
});
adminRouter.delete('/subjects/:id/clos/:cloId', async (req, res) => {
  const subject = await findSubject(req);
  const cloId = id(req.params.cloId, 'CLO');
  if (!subject.clos.id(cloId)) fail(404, 'CLO not found.');
  if (await Resource.exists({ subject: subject._id, clo: cloId })) fail(409, 'This CLO is used by a resource and cannot be deleted.');
  subject.clos.pull(cloId);
  await subject.save();
  res.status(204).end();
});
