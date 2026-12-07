import { randomUUID } from 'node:crypto';
import { Resource, UploadLease } from './models.js';
import { fail } from './helpers.js';

export const uploadPolicy = Object.freeze({ simultaneous: 4, bytesPerAccount: 250 * 1024 * 1024, filesPerAccount: 100 });
let active = 0;

async function checkQuota(req, incoming = 0) {
  const filter = { uploader: req.user._id };
  if (req.params.id) filter._id = { $ne: req.params.id };
  const cast = Resource.find(filter).cast(Resource);
  const [usage] = await Resource.aggregate([{ $match: cast }, { $group: { _id: null, bytes: { $sum: '$size' }, count: { $sum: 1 } } }]).option({ maxTimeMS: 5000 });
  if ((usage?.bytes || 0) + incoming > uploadPolicy.bytesPerAccount || (usage?.count || 0) >= uploadPolicy.filesPerAccount) {
    fail(413, 'Account upload quota reached (250 MiB or 100 files). Ask an Admin to remove unused resources.');
  }
}

export async function beginUpload(req, res, next) {
  if (active >= uploadPolicy.simultaneous) {
    res.set('Retry-After', '5'); return next(Object.assign(new Error('Uploads are busy. Please try again shortly.'), { status: 429 }));
  }
  active++;
  const owner = randomUUID(), key = String(req.user._id);
  let lease = false, heartbeat, finished = false;
  const release = async () => {
    if (finished) return; finished = true;
    clearInterval(heartbeat); active--;
    if (lease) await UploadLease.deleteOne({ _id: key, owner }).catch(error => console.error('Upload lease cleanup failed:', error.message));
  };
  req.releaseUpload = release;
  res.once('finish', release); res.once('close', release);
  try {
    try {
      await UploadLease.findOneAndUpdate({ _id: key, expiresAt: { $lte: new Date() } }, { $set: { owner, expiresAt: new Date(Date.now() + 120000) } }, { upsert: true });
      lease = true;
    } catch (error) {
      if (error.code === 11000) { res.set('Retry-After', '5'); fail(429, 'Only one upload per account can run at a time.'); }
      throw error;
    }
    // A disconnected request may have completed while the lease was being acquired.
    if (finished || req.aborted) { await UploadLease.deleteOne({ _id: key, owner }); return; }
    heartbeat = setInterval(() => UploadLease.updateOne({ _id: key, owner }, { $set: { expiresAt: new Date(Date.now() + 120000) } }).catch(error => console.error('Upload lease refresh failed:', error.message)), 30000);
    heartbeat.unref();
    await checkQuota(req);
    next();
  } catch (error) { await release(); next(error); }
}

export async function checkUploadQuota(req, res, next) {
  try {
    if (req.aborted) fail(400, 'Upload was interrupted.');
    await checkQuota(req, req.file?.size || 0);
    next();
  } catch (error) { next(error); }
}
