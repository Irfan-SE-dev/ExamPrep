import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { User } from './models.js';
import { fail } from './helpers.js';

export const cookieName = 'examprep_session';
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.production, path: '/' };

export function createSession(res, user, confirmedAt = 0) {
  const token = jwt.sign({ version: user.sessionVersion || 0, confirmedAt }, config.jwtSecret, { subject: user._id.toString(), expiresIn: '8h', algorithm: 'HS256' });
  res.cookie(cookieName, token, { ...cookieOptions, maxAge: 8 * 60 * 60 * 1000 });
}

export function clearSession(res) {
  res.clearCookie(cookieName, cookieOptions);
}

export async function authenticate(req, res, next) {
  const token = req.cookies[cookieName];
  if (!token) return next(Object.assign(new Error('Please log in to continue.'), { status: 401 }));
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    req.user = await User.findById(payload.sub);
    if (!req.user) fail(401, 'Your session has expired. Please log in again.');
    if (req.user.suspended) fail(403, 'Your account is suspended. Contact an administrator.');
    if ((payload.version || 0) !== (req.user.sessionVersion || 0)) fail(401, 'Please sign in again.');
    req.confirmedAt = payload.confirmedAt || 0;
    if (process.env.REQUIRE_EMAIL_VERIFICATION === 'true' && !req.user.emailVerified) fail(403, 'Verify your email before continuing.');
    next();
  } catch (error) {
    if (['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error.name)) {
      return next(Object.assign(new Error('Your session has expired. Please log in again.'), { status: 401 }));
    }
    next(error);
  }
}

export const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) return next(Object.assign(new Error('You do not have permission for this action.'), { status: 403 }));
  next();
};

export function requireRecentAdminConfirmation(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const age = Math.floor(Date.now() / 1000) - req.confirmedAt;
  if (!req.confirmedAt || age < 0 || age >= 600) return next(Object.assign(new Error('Confirm your password to continue with this Admin action.'), { status: 428 }));
  next();
}

export async function logout(req, res) {
  const token = req.cookies[cookieName];
  if (token) {
    let payload;
    try { payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }); }
    catch (error) {
      if (!['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error.name)) throw error;
    }
    if (payload) {
      const versionFilter = payload.version ? { sessionVersion: payload.version } : { $or: [{ sessionVersion: 0 }, { sessionVersion: { $exists: false } }] };
      await User.updateOne({ _id: payload.sub, ...versionFilter }, { $inc: { sessionVersion: 1 } });
    }
  }
  clearSession(res);
  res.status(204).end();
}
