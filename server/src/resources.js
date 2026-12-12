import { Router } from 'express';
import { Resource, Subject, Rating, Feedback } from './models.js';
import { budgetLimit, notifyInteraction, updateInteraction } from './security.js';
import { beginUpload, checkUploadQuota } from './upload-security.js';
import { authenticate, requireRole } from './auth.js';
import { fail, id, text, escapeRegex } from './helpers.js';
import { upload, storeFile, removeFile } from './files.js';
import { fileDeliveryHeaders, storedFilePath } from './file-delivery.js';
import { extractResourceContext, generateStructured, askTutor } from './study-ai.js';

export const resourceRouter = Router();
resourceRouter.use(authenticate);
resourceRouter.use(budgetLimit('resources', 180, 60000));
const interactionLimit = budgetLimit('peer-feedback', 20, 60000);
const uploadLimit = budgetLimit('uploads', 20, 900000);
const aiLimit = budgetLimit('ai-study', 12, 60000);

export async function presentResources(docs, userId) {
  if (!docs.length) return [];
  const ids = docs.map(doc => doc._id);
  const summaries = await Rating.aggregate([
    { $match: { resource: { $in: ids } } },
    { $group: { _id: '$resource', average: { $avg: '$stars' }, count: { $sum: 1 } } },
  ]);
  const mine = await Rating.find({ resource: { $in: ids }, user: userId }).lean();
  return docs.map(doc => {
    const value = doc.toObject ? doc.toObject() : doc;
    delete value.storageName;
    delete value.aiQuiz;
    delete value.aiNotes;
    const summary = summaries.find(row => String(row._id) === String(value._id));
    const rating = mine.find(row => String(row.resource) === String(value._id));
    return {
      ...value,
      cloInfo: value.subject?.clos?.find(clo => String(clo._id) === String(value.clo)) || null,
      averageRating: summary ? Math.round(summary.average * 10) / 10 : 0,
      ratingCount: summary?.count || 0,
      myRating: rating?.stars || 0,
    };
  });
}

export const populateResource = query => query.populate('subject').populate('uploader', 'name');

export async function paginatedResources(req, res, filter) {
  const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
  const limit = Math.max(1, Math.min(50, Number.parseInt(req.query.limit, 10) || 12));
  if (req.query.q !== undefined) {
    const keyword = text(req.query.q, 'Search', 0, 120);
    if (keyword) filter.$or = ['title', 'description'].map(field => ({ [field]: new RegExp(escapeRegex(keyword), 'i') }));
  }
  if (req.query.subject) filter.subject = id(req.query.subject, 'subject');
  if (req.query.clo) filter.clo = id(req.query.clo, 'CLO');
  if (req.query.type) {
    const formats = { pdf: 'application/pdf', png: 'image/png', jpeg: 'image/jpeg', txt: 'text/plain' };
    if (!Object.hasOwn(formats, req.query.type)) fail(400, 'Choose PDF, PNG, JPEG, or TXT.');
    filter.mimeType = formats[req.query.type];
  }
  if (req.query.category) {
    if (!['notes', 'past-paper', 'code', 'diagram', 'other'].includes(req.query.category)) fail(400, 'Invalid resource category.');
    if (req.query.category === 'notes') filter.$and = [{ $or: [{ category: 'notes' }, { category: { $exists: false } }] }];
    else filter.category = req.query.category;
  }
  for (const [parameter, operator] of [['from', '$gte'], ['to', '$lte']]) {
    if (!req.query[parameter]) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(req.query[parameter])) fail(400, 'Use YYYY-MM-DD dates.');
    const date = new Date(`${req.query[parameter]}T${parameter === 'to' ? '23:59:59.999' : '00:00:00.000'}Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== req.query[parameter]) fail(400, 'Invalid date.');
    filter.createdAt = { ...filter.createdAt, [operator]: date };
  }
  if (filter.createdAt?.$gte > filter.createdAt?.$lte) fail(400, 'Start date must precede end date.');
  const sort = req.query.sort || 'newest';
  if (!['newest', 'oldest', 'rating', 'relevance'].includes(sort)) fail(400, 'Invalid sort order.');
  const minRating = req.query.minRating ? Number(req.query.minRating) : 0;
  if (!Number.isFinite(minRating) || minRating < 0 || minRating > 5) fail(400, 'Minimum rating must be between 0 and 5.');
  // Cast filters with Mongoose before using them in an aggregation pipeline.
  const castFilter = Resource.find(filter).cast(Resource);
  const pipeline = [
    { $match: castFilter },
    { $lookup: { from: Rating.collection.name, localField: '_id', foreignField: 'resource', as: 'ratings' } },
    { $addFields: { score: { $ifNull: [{ $avg: '$ratings.stars' }, 0] }, relevance: req.query.q ? { $cond: [{ $regexMatch: { input: '$title', regex: escapeRegex(String(req.query.q).trim()), options: 'i' } }, 2, 1] } : 0 } },
    { $match: { score: { $gte: minRating } } },
  ];
  const order = sort === 'rating' ? { score: -1, createdAt: -1, _id: -1 } : sort === 'oldest' ? { createdAt: 1, _id: 1 } : sort === 'relevance' ? { relevance: -1, recommended: -1, createdAt: -1, _id: -1 } : { createdAt: -1, _id: -1 };
  const [result] = await Resource.aggregate([...pipeline, { $facet: {
    rows: [{ $sort: order }, { $skip: (page - 1) * limit }, { $limit: limit }, { $project: { _id: 1 } }],
    count: [{ $count: 'total' }],
  } }]).option({ maxTimeMS: 5000 });
  const selectedIds = result.rows.map(row => row._id);
  const [docs, total] = await Promise.all([
    populateResource(Resource.find({ _id: { $in: selectedIds } })),
    Promise.resolve(result.count[0]?.total || 0),
  ]);
  docs.sort((a, b) => selectedIds.findIndex(value => String(value) === String(a._id)) - selectedIds.findIndex(value => String(value) === String(b._id)));
  res.json({ resources: await presentResources(docs, req.user._id), total, page, pages: Math.ceil(total / limit) });
}

resourceRouter.get('/', (req, res) => paginatedResources(req, res, { status: 'approved' }));
resourceRouter.get('/mine', requireRole('Contributor', 'Admin'), (req, res) => paginatedResources(req, res, { uploader: req.user._id }));

async function submissionFields(body) {
  const title = text(body.title, 'Title', 3, 150);
  const description = text(body.description ?? '', 'Description', 0, 2000);
  const subject = await Subject.findById(id(body.subject, 'subject'));
  if (!subject) fail(400, 'Choose an existing subject.');
  const clo = id(body.clo, 'CLO');
  if (!subject.clos.id(clo)) fail(400, 'The selected CLO does not belong to this subject.');
  const category = body.category || 'notes';
  const language = body.language || 'plain';
  if (!['notes', 'past-paper', 'code', 'diagram', 'other'].includes(category)) fail(400, 'Invalid resource category.');
  if (!['plain', 'cpp', 'python', 'latex'].includes(language)) fail(400, 'Invalid rendering mode.');
  return { title, description, subject: subject._id, clo, category, language };
}

resourceRouter.post('/', requireRole('Contributor', 'Admin'), uploadLimit, beginUpload, upload, checkUploadQuota, async (req, res) => {
  const fields = await submissionFields(req.body);
  const stored = await storeFile(req.file);
  let resource;
  try {
    resource = await Resource.create({ ...fields, uploader: req.user._id, ...stored, status: 'pending' });
  } catch (error) {
    await removeFile(stored.storageName);
    throw error;
  }
  const doc = await populateResource(Resource.findById(resource._id));
  await req.releaseUpload();
  res.status(201).json({ resource: (await presentResources([doc], req.user._id))[0] });
});

resourceRouter.put('/:id/resubmit', requireRole('Contributor', 'Admin'), uploadLimit, beginUpload, upload, checkUploadQuota, async (req, res) => {
  const key = { _id: id(req.params.id, 'resource'), uploader: req.user._id };
  const existing = await Resource.findOne(key).select('+storageName');
  if (!existing) fail(404, 'Your submission was not found.');
  if (existing.status !== 'rejected') fail(409, 'Only rejected submissions can be resubmitted.');
  const fields = await submissionFields(req.body);
  const stored = await storeFile(req.file);
  let updated;
  try {
    updated = await Resource.findOneAndUpdate({ ...key, status: 'rejected' }, {
      $set: { ...fields, ...stored, status: 'pending', rejectionReason: '' },
      $unset: { reviewedBy: 1, reviewedAt: 1 },
    }, { new: true, runValidators: true });
    if (!updated) fail(409, 'This submission has changed. Refresh it before trying again.');
  } catch (error) {
    await removeFile(stored.storageName);
    throw error;
  }
  await removeFile(existing.storageName);
  const doc = await populateResource(Resource.findById(updated._id));
  await req.releaseUpload();
  res.json({ resource: (await presentResources([doc], req.user._id))[0] });
});

async function accessibleResource(req, includeFile = false) {
  let query = Resource.findById(id(req.params.id, 'resource'));
  if (includeFile) query = query.select('+storageName');
  const doc = await populateResource(query);
  if (!doc) fail(404, 'Resource not found.');
  if (doc.status !== 'approved' && req.user.role !== 'Admin' && String(doc.uploader?._id) !== String(req.user._id)) {
    fail(404, 'Resource not found.');
  }
  return doc;
}

resourceRouter.post('/:id/generate-quiz', aiLimit, async (req, res) => {
  const resource = await accessibleResource(req, true);
  if (!req.body.regenerate && resource.aiQuiz?.length) return res.json({ quiz: resource.aiQuiz, cached: true });
  const context = await extractResourceContext(resource);
  const data = await generateStructured(`Create 5 to 8 multiple choice questions based only on this study resource. Return JSON with property "quiz": an array of objects {"question": string, "options": [exactly 4 strings], "correctIndex": integer 0-3, "explanation": string}.\nResource:\n${context}`);
  const quiz = data.quiz;
  if (!Array.isArray(quiz) || quiz.length < 5 || quiz.length > 8 || quiz.some(item => !item || typeof item.question !== 'string' || !Array.isArray(item.options) || item.options.length !== 4 || item.options.some(option => typeof option !== 'string') || !Number.isInteger(item.correctIndex) || item.correctIndex < 0 || item.correctIndex > 3 || typeof item.explanation !== 'string')) {
    throw Object.assign(new Error('The AI returned an invalid quiz. Please try again.'), { status: 502 });
  }
  resource.aiQuiz = quiz;
  await resource.save();
  res.json({ quiz, cached: false });
});

resourceRouter.post('/:id/summarize', aiLimit, async (req, res) => {
  const resource = await accessibleResource(req, true);
  if (!req.body.regenerate && resource.aiNotes?.overview) return res.json({ notes: resource.aiNotes, cached: true });
  const context = await extractResourceContext(resource);
  const data = await generateStructured(`Create revision notes based only on this study resource. Return JSON: {"overview": 2-3 sentence string, "keyConcepts": array of 5-8 concise strings, "likelyExamQuestions": array of 3-5 short-answer question strings}.\nResource:\n${context}`);
  const notes = data;
  if (typeof notes.overview !== 'string' || !Array.isArray(notes.keyConcepts) || notes.keyConcepts.length < 5 || notes.keyConcepts.length > 8 || notes.keyConcepts.some(item => typeof item !== 'string') || !Array.isArray(notes.likelyExamQuestions) || notes.likelyExamQuestions.length < 3 || notes.likelyExamQuestions.length > 5 || notes.likelyExamQuestions.some(item => typeof item !== 'string')) {
    throw Object.assign(new Error('The AI returned invalid revision notes. Please try again.'), { status: 502 });
  }
  resource.aiNotes = notes;
  await resource.save();
  res.json({ notes, cached: false });
});

resourceRouter.post('/:id/ask', aiLimit, async (req, res) => {
  const resource = await accessibleResource(req, true);
  const message = text(req.body.message, 'Message', 1, 1200);
  const history = Array.isArray(req.body.history) ? req.body.history.slice(-8).filter(item =>
    item && ['user', 'assistant'].includes(item.role) && typeof item.content === 'string' && item.content.trim().length,
  ).map(item => ({ role: item.role, content: item.content.trim().slice(0, 1200) })) : [];
  const context = await extractResourceContext(resource);
  res.json({ answer: await askTutor(context, message, history) });
});

resourceRouter.get('/:id', async (req, res) => {
  const resource = await accessibleResource(req);
  const feedback = await Feedback.findOne({ resource: resource._id, user: req.user._id });
  const helpfulCount = await Feedback.countDocuments({ resource: resource._id, kind: 'helpful' });
  res.json({ resource: { ...(await presentResources([resource], req.user._id))[0], myFeedback: feedback?.kind || '', helpfulCount } });
});

resourceRouter.put('/:id/feedback', requireRole('Viewer', 'Contributor'), interactionLimit, async (req, res) => {
  const resource = await Resource.findOne({ _id: id(req.params.id, 'resource'), status: 'approved' });
  if (!resource) fail(404, 'Approved resource not found.');
  const kind = req.body.kind;
  if (!['helpful', 'inaccurate', 'outdated'].includes(kind)) fail(400, 'Choose helpful, inaccurate, or outdated.');
  const reason = text(req.body.reason || '', 'Feedback', kind === 'helpful' ? 0 : 3, 500);
  const key = { resource: resource._id, user: req.user._id };
  const changed = await updateInteraction(Feedback, key, { kind, reason }, { resolved: false });
  if (changed) await notifyInteraction({ user: resource.uploader, resource: resource._id, actor: req.user._id, kind: 'feedback', message: `Your resource “${resource.title}” received ${kind} feedback.` });
  res.json({ message: !changed ? 'Your feedback is already saved. Update the reason if you need to report a new issue.' : kind === 'helpful' ? 'Thank you for your feedback.' : 'Your report has been added to the admin review queue.' });
});

resourceRouter.get('/:id/file', async (req, res, next) => {
  const resource = await accessibleResource(req, true);
  // Only Admins may inspect files before approval. Uploaders can see status, not unapproved file bytes.
  if (resource.status !== 'approved' && req.user.role !== 'Admin') fail(403, 'This file is awaiting approval or was rejected.');
  res.set(fileDeliveryHeaders(resource, req.query.download === '1'));
  res.sendFile(storedFilePath(resource), error => {
    if (error) next(error.code === 'ENOENT' ? Object.assign(new Error('The stored file is missing. Contact an administrator.'), { status: 404 }) : error);
  });
});

resourceRouter.put('/:id/rating', requireRole('Viewer', 'Contributor'), interactionLimit, async (req, res) => {
  const resource = await Resource.findOne({ _id: id(req.params.id, 'resource'), status: 'approved' });
  if (!resource) fail(404, 'Approved resource not found.');
  const stars = req.body.stars;
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) fail(400, 'Choose a whole-number rating from 1 to 5.');
  const key = { resource: resource._id, user: req.user._id };
  const changed = await updateInteraction(Rating, key, { stars });
  const doc = await populateResource(Resource.findById(resource._id));
  if (changed) await notifyInteraction({ user: resource.uploader, resource: resource._id, actor: req.user._id, kind: 'rating', message: `Your resource “${resource.title}” received a ${stars}-star rating.` });
  res.json({ resource: (await presentResources([doc], req.user._id))[0] });
});
