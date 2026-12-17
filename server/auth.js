import crypto from 'node:crypto';

const SESSION_COOKIE_NAME = 'ph_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

// Derive a stable fallback secret when SESSION_SECRET isn't set so serverless functions verify cookies consistently.
const runtimeSecret =
  process.env.SESSION_SECRET ||
  (process.env.DATABASE_URL || process.env.POSTGRES_URL
    ? crypto
        .createHash('sha256')
        .update(`panda-house:${process.env.DATABASE_URL || process.env.POSTGRES_URL}`)
        .digest('hex')
    : crypto.randomBytes(32).toString('hex'));

export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

/**
 * Hash a plaintext password using scrypt and a per-password 16-byte salt.
 * @param {string} password
 * @returns {string}
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verify a plaintext password against a stored scrypt hash in constant time.
 * @param {string} password
 * @param {string} storedHash
 * @returns {boolean}
 */
export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

/**
 * Generate a 24-character URL-safe random token for table QR URLs.
 * @returns {string}
 */
export function generateQrToken() {
  return crypto.randomBytes(18).toString('base64url');
}

/**
 * Create a signed session token for an authenticated user.
 * @param {{ id: number, role: string, username: string }} user
 * @returns {string}
 */
export function createSessionToken(user) {
  const payload = {
    uid: user.id,
    role: user.role,
    username: user.username,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', runtimeSecret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

/**
 * Verify and decode a signed session token.
 * @param {string | undefined} token
 * @returns {{ uid: number, role: string, username: string, exp: number } | null}
 */
export function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', runtimeSecret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload.uid || !payload.exp || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

/**
 * Parse cookies from an incoming HTTP request header.
 * @param {string | undefined} cookieHeader
 * @returns {Record<string, string>}
 */
export function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    result[key] = decodeURIComponent(val);
  }
  return result;
}

export function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS,
    secure: process.env.NODE_ENV === 'production',
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
  });
}

export function getSessionFromRequest(req) {
  const cookies = parseCookies(req.headers.cookie);
  return verifySessionToken(cookies[SESSION_COOKIE_NAME]);
}

/**
 * Simple in-memory fixed-window rate limiter keyed by caller-defined key.
 */
export function createRateLimiter({ windowMs, maxRequests, message }) {
  const buckets = new Map();

  return function rateLimitMiddleware(keyFn) {
    return (req, res, next) => {
      const key = keyFn(req);
      const now = Date.now();
      const entry = buckets.get(key);
      if (!entry || entry.resetAt <= now) {
        buckets.set(key, { count: 1, resetAt: now + windowMs });
        return next();
      }
      if (entry.count >= maxRequests) {
        const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
        res.setHeader('Retry-After', String(retryAfterSec));
        return res.status(429).json({
          error: message || 'Too many requests. Please wait a moment.',
          retryAfterSec,
        });
      }
      entry.count += 1;
      return next();
    };
  };
}
