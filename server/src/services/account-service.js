import { randomBytes, createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { AccountToken } from '../models.js';
import { config, serverRoot } from '../config.js';
import { fail } from '../helpers.js';
import { takeBudget } from '../security.js';

export const digest = value => createHash('sha256').update(value).digest('hex');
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
