import bcrypt from 'bcryptjs';
import { User, publicUser } from '../models.js';
import { createSession } from '../auth.js';
import { recordSecurityEvent } from '../security.js';
import { config } from '../config.js';
import { text, emailAddress, passwordValue, fail } from '../helpers.js';
import { checkRegistrationEmail, sendAccountLink } from '../services/account-service.js';

export async function register(req, res) {
  const name = text(req.body.name, 'Name', 2, 80);
  const email = emailAddress(req.body.email);
  checkRegistrationEmail(email);
  const password = passwordValue(req.body.password);
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({ name, email, passwordHash, role: 'Viewer' });
  if (process.env.REQUIRE_EMAIL_VERIFICATION === 'true') {
    await sendAccountLink(user, 'verify');
    return res.status(201).json({ verificationRequired: true, message: 'Check your email to verify your account before signing in.' });
  }
  createSession(res, user);
  res.status(201).json({ user: publicUser(user) });
}

export async function login(req, res) {
  const email = emailAddress(req.body.email);
  const password = passwordValue(req.body.password);
  const user = await User.findOne({ email }).select('+passwordHash');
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
}
