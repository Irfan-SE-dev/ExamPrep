import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomBytes, createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { User, Rating, Resource, Notification, AccountToken, publicUser } from './models.js';
import { authenticate, createSession } from './auth.js';
import { config, serverRoot } from './config.js';
import { emailAddress, passwordValue, text, id, fail } from './helpers.js';
import { accountKey, budgetLimit, takeBudget, recordSecurityEvent } from './security.js';

export const accountsRouter = Router();
const digest = value => createHash('sha256').update(value).digest('hex');
export const allowedDomains = () => (process.env.ALLOWED_EMAIL_DOMAINS || '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
export function checkRegistrationEmail(email) {
  const domains = allowedDomains();
  if (domains.length && !domains.includes(email.split('@')[1])) fail(400, `Use an email from: ${domains.join(', ')}.`);
}
export async function sendAccountLink(user, purpose) {
  const budget = await takeBudget(`email-${purpose}`, String(user._id), 1, 60000);
  if (!budget.allowed) return false;
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + (purpose === 'reset' ? 30 * 60 : 24 * 60 * 60) * 1000);
  const record = await AccountToken.create({ user: user._id, hash: digest(token), purpose, expiresAt });
  // Fragments keep the token out of server access logs and referrer URLs.
  const link = `${config.clientOrigin}/${purpose === 'reset' ? 'reset-password' : 'verify-email'}#${token}`;
  const message = { from: process.env.SMTP_FROM || 'ExamPrep <no-reply@examprep.local>', to: user.email,
    subject: purpose === 'reset' ? 'Reset your ExamPrep password' : 'Verify your ExamPrep email',
    text: `${purpose === 'reset' ? 'Reset your password' : 'Verify your email'}: ${link}\nExpires: ${expiresAt.toISOString()}\nIf you did not request this, ignore this message.` };
  try {
    if (process.env.MAIL_MODE === 'smtp') {
      if (!process.env.SMTP_HOST || !process.env.SMTP_FROM) throw new Error('SMTP_HOST and SMTP_FROM are required.');
      const transport = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), secure: process.env.SMTP_SECURE === 'true',
        ...(process.env.SMTP_USER ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } } : {}),
        connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 10000 });
      await transport.sendMail(message);
    } else {
      if (config.production) throw new Error('Production email requires MAIL_MODE=smtp.');
      const directory = process.env.MAIL_PREVIEW_DIR || path.join(serverRoot, '.mail-preview');
      await mkdir(directory, { recursive: true });
      await writeFile(path.join(directory, `${Date.now()}-${randomBytes(6).toString('hex')}.json`), JSON.stringify(message, null, 2), { flag: 'wx', mode: 0o600 });
    }
  } catch (error) {
    await AccountToken.deleteOne({ _id: record._id });
    console.error('Account email delivery failed:', error.message);
    fail(503, 'Email delivery is unavailable. Please try again later.');
  }
}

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
