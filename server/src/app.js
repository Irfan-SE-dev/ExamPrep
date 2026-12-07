import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { config, serverRoot } from './config.js';
import { User, Subject, publicUser } from './models.js';
import { authenticate, logout, createSession } from './auth.js';
import { accountKey, budgetLimit, recordSecurityEvent } from './security.js';
import { text, emailAddress, passwordValue, fail } from './helpers.js';
import { resourceRouter } from './resources.js';
import { adminRouter } from './admin.js';
import { accountsRouter, checkRegistrationEmail, sendAccountLink } from './accounts.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // Configure an exact proxy hop count only when the deployment topology is known.
  if (config.trustProxyHops) app.set('trust proxy', config.trustProxyHops);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' },
    contentSecurityPolicy: { directives: { 'upgrade-insecure-requests': config.production ? [] : null } },
  }));
  app.use(cors({ origin: config.clientOrigin, credentials: true }));
  app.use('/api', rateLimit({ windowMs: 60000, limit: 600, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { message: 'Too many API requests. Please try again shortly.' } }));
  app.use(express.json({ limit: '32kb' }));
  app.use((req, res, next) => { req.body ??= {}; next(); });
  app.use(cookieParser());
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin && req.headers.origin !== config.clientOrigin) {
      return next(Object.assign(new Error('Request origin is not allowed.'), { status: 403 }));
    }
    next();
  });
  const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { message: 'Too many authentication attempts. Try again in 15 minutes.' } });
  app.get('/api/health', (req, res) => {
    const connected = mongoose.connection.readyState === 1;
    res.status(connected ? 200 : 503).json({ status: connected ? 'ok' : 'database unavailable' });
  });
  app.post('/api/auth/register', authLimit, async (req, res) => {
    const name = text(req.body.name, 'Name', 2, 80);
    const email = emailAddress(req.body.email);
    checkRegistrationEmail(email);
    const password = passwordValue(req.body.password);
    const passwordHash = await bcrypt.hash(password, 12);
    // Never copy role (or other privileged fields) from the registration payload.
    const user = await User.create({ name, email, passwordHash, role: 'Viewer' });
    if (process.env.REQUIRE_EMAIL_VERIFICATION === 'true') {
      await sendAccountLink(user, 'verify');
      return res.status(201).json({ verificationRequired: true, message: 'Check your email to verify your account before signing in.' });
    }
    createSession(res, user);
    res.status(201).json({ user: publicUser(user) });
  });
  app.post('/api/auth/login', authLimit, budgetLimit('login', 15, 900000, accountKey), async (req, res) => {
    const email = emailAddress(req.body.email);
    const password = passwordValue(req.body.password);
    const user = await User.findOne({ email }).select('+passwordHash');
    // Perform bcrypt work even for missing accounts to reduce timing differences.
    const valid = await bcrypt.compare(password, user?.passwordHash || '$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW');
    if (!user || !valid) {
      await recordSecurityEvent({ actor: user?._id, action: 'login', outcome: 'denied', status: 401 });
      fail(401, 'Email or password is incorrect.');
    }
    if (user.suspended) fail(403, 'Your account is suspended. Contact an administrator.');
    if (process.env.REQUIRE_EMAIL_VERIFICATION === 'true' && !user.emailVerified) fail(403, 'Verify your email before signing in. Use Resend verification if needed.');
    if (config.production && user.role === 'Admin' && password === 'ExamPrep123!') fail(403, 'Change the default demo Admin password before production use.');
    await recordSecurityEvent({ actor: user._id, action: 'login', outcome: 'allowed', status: 200 });
    createSession(res, user);
    res.json({ user: publicUser(user) });
  });
  app.post('/api/auth/logout', logout);
  app.get('/api/auth/me', authenticate, (req, res) => res.json({ user: publicUser(req.user) }));
  app.use('/api/auth', (req, res, next) => req.method === 'POST' ? authLimit(req, res, next) : next(), accountsRouter);
  app.get('/api/subjects', authenticate, async (req, res) => res.json({ subjects: await Subject.find().sort({ code: 1 }) }));
  app.use('/api/resources', resourceRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', (req, res) => res.status(404).json({ message: 'API endpoint not found.' }));

  const clientDist = path.resolve(serverRoot, '../client/dist');
  if (existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist, { index: false }));
    app.get('/{*path}', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'Files must be 25 MB or smaller.' });
    if (error.name === 'MulterError') return res.status(400).json({ message: 'Upload one file only, with the required resource fields.' });
    if (error.code === 11000) return res.status(409).json({ message: 'That email or subject code already exists.' });
    if (error.name === 'ValidationError' || error.name === 'CastError') return res.status(400).json({ message: 'Invalid data. Check the form fields.' });
    const status = error.status >= 400 && error.status < 600 ? error.status : 500;
    if (status === 500) console.error(error);
    res.status(status).json({ message: status === 500 ? 'Something went wrong. Please try again.' : error.message });
  });
  return app;
}
