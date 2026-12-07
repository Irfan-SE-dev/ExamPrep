import { createHash } from 'node:crypto';
import { SecurityBucket, SecurityEvent, Notification } from './models.js';
import { fail } from './helpers.js';

const hash = value => createHash('sha256').update(value).digest('hex');
export const accountKey = req => typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 254) : 'invalid';

// MongoDB provides atomic counters across processes; expiry cleanup is not relied on for enforcement.
export async function takeBudget(scope, key, limit, windowMs) {
  const slot = Math.floor(Date.now() / windowMs);
  const bucketId = hash(`${scope}:${key}:${slot}`);
  const expiresAt = new Date((slot + 1) * windowMs);
  let bucket;
  try { bucket = await SecurityBucket.findOneAndUpdate({ _id: bucketId }, { $inc: { count: 1 }, $setOnInsert: { expiresAt } }, { upsert: true, new: true }); }
  catch (error) {
    if (error.code !== 11000) throw error;
    bucket = await SecurityBucket.findByIdAndUpdate(bucketId, { $inc: { count: 1 } }, { new: true });
  }
  return { allowed: bucket.count <= limit, retryAfter: Math.max(1, Math.ceil((expiresAt.getTime() - Date.now()) / 1000)) };
}

export function budgetLimit(scope, limit, windowMs, key = req => String(req.user._id)) {
  return async (req, res, next) => {
    try {
      const budget = await takeBudget(scope, key(req), limit, windowMs);
      if (!budget.allowed) {
        res.set('Retry-After', String(budget.retryAfter));
        fail(429, 'Too many requests for this account. Please try again later.');
      }
      next();
    } catch (error) { next(error); }
  };
}

export async function recordSecurityEvent(event) {
  await SecurityEvent.create(event);
}

export async function notifyInteraction({ user, resource, actor, kind, message }) {
  // One notification per actor/resource/action in each 15-minute window, even if values are toggled.
  const dedupeKey = hash(`${actor}:${resource}:${kind}:${Math.floor(Date.now() / 900000)}`);
  try { await Notification.create({ user, resource, message, dedupeKey }); }
  catch (error) { if (error.code !== 11000) throw error; }
}

export async function updateInteraction(model, key, values, extra = {}) {
  const filter = { ...key, $or: Object.entries(values).map(([field, value]) => ({ [field]: { $ne: value } })) };
  let result;
  try { result = await model.updateOne(filter, { $set: { ...values, ...extra } }, { upsert: true, runValidators: true }); }
  catch (error) {
    if (error.code !== 11000) throw error;
    result = await model.updateOne(filter, { $set: { ...values, ...extra } }, { runValidators: true });
  }
  return !!(result.modifiedCount || result.upsertedCount);
}
