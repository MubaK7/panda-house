import express from 'express';
import {
  asyncHandler,
  clearSessionCookie,
  createRateLimiter,
  createSessionToken,
  getSessionFromRequest,
  setSessionCookie,
  verifyPassword,
} from '../auth.js';
import { logActivity } from '../db.js';

export function createAuthRouter(db, options = {}) {
  const router = express.Router();

  const loginLimiter = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    maxRequests: options.loginMaxRequests ?? 20,
    message: 'Too many login attempts. Please wait a few minutes.',
  });

  router.post(
    '/login',
    loginLimiter((req) => `login:${req.ip || 'local'}`),
    asyncHandler(async (req, res) => {
      const username = String(req.body?.username || '').trim();
      const password = String(req.body?.password || '');

      if (!username || !password) {
        return res.status(400).json({ error: 'Username/phone and password are required.' });
      }

      const user = await db.get(
        'SELECT * FROM users WHERE lower(username) = lower(?) OR phone = ? LIMIT 1',
        [username, username]
      );

      if (!user || !verifyPassword(password, user.password_hash)) {
        return res.status(401).json({ error: 'Invalid username or password.' });
      }

      if (!user.is_active) {
        return res.status(403).json({
          error: 'This account has been disabled. Please contact the Panda House manager.',
        });
      }

      await db.run('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?', [user.id]);
      await logActivity(db, {
        userId: user.id,
        actorName: user.name,
        action: 'login',
        entity: 'user',
        entityId: user.id,
        newValue: user.role,
      });

      const token = createSessionToken(user);
      setSessionCookie(res, token);

      return res.json({
        user: {
          id: user.id,
          name: user.name,
          username: user.username,
          phone: user.phone,
          role: user.role,
        },
      });
    })
  );

  router.post('/logout', (req, res) => {
    clearSessionCookie(res);
    return res.json({ ok: true });
  });

  router.get(
    '/me',
    asyncHandler(async (req, res) => {
      const session = getSessionFromRequest(req);
      if (!session) {
        return res.status(401).json({ error: 'Not authenticated.' });
      }
      const user = await db.get(
        'SELECT id, name, username, phone, role, is_active FROM users WHERE id = ?',
        [session.uid]
      );
      if (!user || !user.is_active) {
        clearSessionCookie(res);
        return res.status(401).json({ error: 'Session expired or account disabled.' });
      }
      return res.json({
        user: {
          id: user.id,
          name: user.name,
          username: user.username,
          phone: user.phone,
          role: user.role,
        },
      });
    })
  );

  return router;
}

export function requireRole(db, allowedRoles) {
  return asyncHandler(async (req, res, next) => {
    const session = getSessionFromRequest(req);
    if (!session) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const user = await db.get(
      'SELECT id, name, username, phone, role, is_active FROM users WHERE id = ?',
      [session.uid]
    );
    if (!user || !user.is_active) {
      clearSessionCookie(res);
      return res.status(401).json({ error: 'Account is disabled or unavailable.' });
    }
    if (!allowedRoles.includes(user.role)) {
      return res.status(403).json({ error: 'You do not have permission for this section.' });
    }
    req.user = user;
    return next();
  });
}
