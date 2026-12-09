import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User, Rating, Resource, Notification, AccountToken, publicUser } from './models.js';
import { authenticate, createSession } from './auth.js';
import { config } from './config.js';
import { emailAddress, passwordValue, text, id, fail } from './helpers.js';
import { accountKey, budgetLimit, recordSecurityEvent } from './security.js';
import { digest, sendAccountLink } from './services/account-service.js';

export const accountsRouter = Router();

accountsRouter.post('/forgot-password', budgetLimit('recovery-recipient', 5, 900000, accountKey), async (req, res) => {
  const email = emailAddress(req.body.email);
  const user = await User.findOne({ email, suspended: { $ne: true } });
  if (user) await sendAccountLink(user, 'reset').catch(() => {});
  res.json({ message: 'If an eligible account exists, password reset instructions have been sent.' });
});
accountsRouter.post('/reset-password', budgetLimit('reset-attempts', 10, 900000, req => String(req.body.token || '').slice(0, 128)), async (req, res) => {
  const password = passwordValue(req.body.password);
  const token = text(req.body.token, 'Token', 64, 64);
  const validToken = await AccountToken.exists({ hash: digest(token), purpose: 'reset', expiresAt: { $gt: new Date() } });
  if (!validToken) fail(400, 'This reset link is invalid or expired.');
  const passwordHash = await bcrypt.hash(password, 12);
  const record = await AccountToken.findOneAndDelete({ hash: digest(token), purpose: 'reset', expiresAt: { $gt: new Date() } });
  if (!record) fail(400, 'This reset link is invalid or expired.');
  const user = await User.findOneAndUpdate({ _id: record.user, suspended: { $ne: true } }, { $set: { passwordHash }, $inc: { sessionVersion: 1 } });
  if (!user) fail(400, 'This account cannot be reset.');
  await AccountToken.deleteMany({ user: record.user, purpose: 'reset' });
  await recordSecurityEvent({ actor: record.user, action: 'password-reset', outcome: 'allowed', status: 200 });
  res.json({ message: 'Password updated. Sign in with your new password.' });
});
accountsRouter.post('/verify-email', async (req, res) => {
  const token = text(req.body.token, 'Token', 64, 64);
  const record = await AccountToken.findOneAndDelete({ hash: digest(token), purpose: 'verify', expiresAt: { $gt: new Date() } });
  if (!record) fail(400, 'This verification link is invalid or expired.');
  await User.updateOne({ _id: record.user }, { $set: { emailVerified: true } });
  await AccountToken.deleteMany({ user: record.user, purpose: 'verify' });
  res.json({ message: 'Email verified. You can now sign in.' });
});
accountsRouter.post('/resend-verification', budgetLimit('verification-recipient', 5, 900000, accountKey), async (req, res) => {
  const user = await User.findOne({ email: emailAddress(req.body.email), emailVerified: { $ne: true }, suspended: { $ne: true } });
  if (user) await sendAccountLink(user, 'verify').catch(() => {});
  res.json({ message: 'If verification is needed, a new link has been sent.' });
});
accountsRouter.get('/profile', authenticate, async (req, res) => {
  const ratings = await Rating.find({ user: req.user._id }).populate({ path: 'resource', match: { status: 'approved' }, select: 'title' }).sort({ updatedAt: -1 }).limit(100);
  res.json({ user: publicUser(req.user), ratings: ratings.filter(row => row.resource), uploadCount: await Resource.countDocuments({ uploader: req.user._id }) });
});
accountsRouter.patch('/profile', authenticate, async (req, res) => {
  const name = text(req.body.name, 'Name', 2, 80);
  const user = await User.findByIdAndUpdate(req.user._id, { $set: { name } }, { new: true });
  res.json({ user: publicUser(user) });
});
accountsRouter.post('/change-password', authenticate, budgetLimit('password-change', 5, 900000), async (req, res) => {
  const user = await User.findById(req.user._id).select('+passwordHash');
  const password = passwordValue(req.body.password);
  if (typeof req.body.currentPassword !== 'string' || !await bcrypt.compare(req.body.currentPassword, user.passwordHash)) fail(400, 'Current password is incorrect.');
  const updated = await User.findByIdAndUpdate(user._id, { $set: { passwordHash: await bcrypt.hash(password, 12) }, $inc: { sessionVersion: 1 } }, { new: true });
  createSession(res, updated);
  await recordSecurityEvent({ actor: user._id, action: 'password-change', outcome: 'allowed', status: 200 });
  res.json({ message: 'Password changed. Other sessions have been signed out.' });
});

accountsRouter.post('/reauthenticate', authenticate, budgetLimit('admin-confirmation', 5, 900000), async (req, res) => {
  if (req.user.role !== 'Admin') fail(403, 'Admin access is required.');
  const user = await User.findById(req.user._id).select('+passwordHash');
  const valid = typeof req.body.password === 'string' && Buffer.byteLength(req.body.password, 'utf8') <= 72 && await bcrypt.compare(req.body.password, user.passwordHash);
  await recordSecurityEvent({ actor: user._id, action: 'admin-confirmation', outcome: valid ? 'allowed' : 'denied', status: valid ? 200 : 401 });
  if (!valid) fail(401, 'Password confirmation failed.');
  if (config.production && req.body.password === 'ExamPrep123!') fail(403, 'Change the default demo Admin password before production use.');
  createSession(res, user, Math.floor(Date.now() / 1000));
  res.json({ message: 'Admin actions confirmed for 10 minutes.' });
});
accountsRouter.get('/notifications', authenticate, async (req, res) => {
  const notifications = await Notification.find({ user: req.user._id }).sort({ createdAt: -1, _id: -1 }).limit(100);
  res.json({ notifications, unread: await Notification.countDocuments({ user: req.user._id, read: false }) });
});
accountsRouter.patch('/notifications/:id/read', authenticate, async (req, res) => {
  const notification = await Notification.findOneAndUpdate({ _id: id(req.params.id), user: req.user._id }, { $set: { read: true } }, { new: true });
  if (!notification) fail(404, 'Notification not found.');
  res.json({ notification });
});
