import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['Viewer', 'Contributor', 'Admin'], default: 'Viewer' },
  suspended: { type: Boolean, default: false },
  emailVerified: { type: Boolean, default: false },
  sessionVersion: { type: Number, default: 0 },
}, { timestamps: true });

const subjectSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 20 },
  clos: [{
    code: { type: String, required: true, trim: true, maxlength: 20 },
    description: { type: String, required: true, trim: true, maxlength: 300 },
  }],
}, { timestamps: true });

const resourceSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 150 },
  category: { type: String, enum: ['notes', 'past-paper', 'code', 'diagram', 'other'], default: 'notes' },
  language: { type: String, enum: ['plain', 'cpp', 'python', 'latex'], default: 'plain' },
  recommended: { type: Boolean, default: false },
  description: { type: String, default: '', maxlength: 2000 },
  subject: { type: Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
  clo: { type: Schema.Types.ObjectId, required: true, index: true },
  uploader: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  storageName: { type: String, required: true, select: false },
  originalName: { type: String, required: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true },
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'archived'], default: 'pending', index: true },
  rejectionReason: { type: String, default: '', maxlength: 500 },
  reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: Date,
  seedKey: { type: String, unique: true, sparse: true },
  aiQuiz: { type: Schema.Types.Mixed, default: null },
  aiNotes: { type: Schema.Types.Mixed, default: null },
}, { timestamps: true });
resourceSchema.index({ status: 1, createdAt: -1 });

const ratingSchema = new Schema({
  resource: { type: Schema.Types.ObjectId, ref: 'Resource', required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  stars: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
}, { timestamps: true });
ratingSchema.index({ resource: 1, user: 1 }, { unique: true });

export const User = model('User', userSchema);
export const Subject = model('Subject', subjectSchema);
export const Resource = model('Resource', resourceSchema);
export const Rating = model('Rating', ratingSchema);

const feedbackSchema = new Schema({
  resource: { type: Schema.Types.ObjectId, ref: 'Resource', required: true, index: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  kind: { type: String, enum: ['helpful', 'inaccurate', 'outdated'], required: true },
  reason: { type: String, default: '', maxlength: 500 },
  resolved: { type: Boolean, default: false },
}, { timestamps: true });
feedbackSchema.index({ resource: 1, user: 1 }, { unique: true });
export const Feedback = model('Feedback', feedbackSchema);
const notificationSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  message: { type: String, required: true },
  resource: { type: Schema.Types.ObjectId, ref: 'Resource' },
  read: { type: Boolean, default: false },
  dedupeKey: { type: String, select: false },
}, { timestamps: true });
notificationSchema.index({ dedupeKey: 1 }, { unique: true, sparse: true });
export const Notification = model('Notification', notificationSchema);
const tokenSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  hash: { type: String, required: true, unique: true },
  purpose: { type: String, enum: ['reset', 'verify'], required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});
export const AccountToken = model('AccountToken', tokenSchema);

export const SecurityBucket = model('SecurityBucket', new Schema({
  _id: String,
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, expires: 0 },
}));
export const UploadLease = model('UploadLease', new Schema({
  _id: String,
  owner: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}));
export const SecurityEvent = model('SecurityEvent', new Schema({
  actor: { type: Schema.Types.ObjectId, ref: 'User' },
  action: { type: String, required: true },
  target: String,
  outcome: { type: String, required: true },
  status: Number,
  createdAt: { type: Date, default: Date.now, expires: 90 * 24 * 60 * 60 },
}));

export function publicUser(user) {
  return { id: user._id.toString(), name: user.name, email: user.email, role: user.role, suspended: !!user.suspended, emailVerified: !!user.emailVerified };
}
