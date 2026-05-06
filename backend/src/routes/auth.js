'use strict';

const express = require('express');
const jwt = require('jsonwebtoken');
const { randomUUID, randomInt, createHash, timingSafeEqual } = require('crypto');
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validate');
const {
  requestCodeLimiter,
  verifyCodeLimiter,
  completeSignupLimiter,
} = require('../middleware/rateLimiter');
const { sendVerificationCode } = require('../services/mailer');
const { logAction } = require('../services/audit');

const router = express.Router();

const JWT_ISSUER = 'healthcare-mvp';
const ACCESS_TOKEN_EXPIRES_IN = process.env.ACCESS_TOKEN_EXPIRES_IN || '1h';
const REGISTRATION_TOKEN_EXPIRES_IN = process.env.REGISTRATION_TOKEN_EXPIRES_IN || '10m';
const VERIFICATION_CODE_LENGTH = parseInt(process.env.VERIFICATION_CODE_LENGTH || '6', 10);
const VERIFICATION_CODE_EXPIRES_MS = parseInt(process.env.VERIFICATION_CODE_EXPIRES_MS || '600000', 10);
const VERIFICATION_RESEND_COOLDOWN_MS = parseInt(process.env.VERIFICATION_RESEND_COOLDOWN_MS || '60000', 10);
const VERIFY_LOCK_MAX_ATTEMPTS = parseInt(process.env.VERIFY_LOCK_MAX_ATTEMPTS || '5', 10);
const VERIFY_LOCK_MS = parseInt(process.env.VERIFY_LOCK_MS || '900000', 10);

const verifyAttemptState = new Map();

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function toSqliteDatetime(ms = Date.now()) {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

function parseSqliteDatetimeToMs(value) {
  return Date.parse(`${value}Z`);
}

function generateNumericCode(length) {
  const digits = [];
  for (let i = 0; i < length; i += 1) {
    digits.push(String(randomInt(0, 10)));
  }
  return digits.join('');
}

// UNSAFE (before):
// OTP codes hashed with plain SHA-256 without salt. If the database is
// compromised, an attacker can precompute all 6-digit codes (only 1M
// combinations) and instantly match any stored hash.
//
// function hashCode(code) {
//   return createHash('sha256').update(code).digest('hex');
// }

// FIXED: Use HMAC-SHA256 with server-side secret key. Even with DB access,
// attacker cannot precompute hashes without knowing the HMAC key.
const OTP_HMAC_KEY = process.env.OTP_HMAC_KEY || process.env.JWT_SECRET;
function hashCode(code) {
  return require('crypto').createHmac('sha256', OTP_HMAC_KEY).update(code).digest('hex');
}

function secureEqualHex(hexA, hexB) {
  const a = Buffer.from(hexA, 'hex');
  const b = Buffer.from(hexB, 'hex');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function makeAttemptKey(req, email) {
  return `${email}:${req.ip}`;
}

function makeClientFingerprint(req) {
  const userAgent = String(req.get('user-agent') || '').slice(0, 200);
  return createHash('sha256').update(`${req.ip}|${userAgent}`).digest('hex');
}

function isVerifyLocked(key) {
  const state = verifyAttemptState.get(key);
  if (!state) return { locked: false, retryAfterSec: 0 };
  if (!state.lockedUntil || Date.now() >= state.lockedUntil) {
    verifyAttemptState.delete(key);
    return { locked: false, retryAfterSec: 0 };
  }
  return {
    locked: true,
    retryAfterSec: Math.ceil((state.lockedUntil - Date.now()) / 1000),
  };
}

function registerVerifyFailure(key) {
  const now = Date.now();
  const state = verifyAttemptState.get(key) || { failures: 0, lockedUntil: 0 };
  state.failures += 1;
  if (state.failures >= VERIFY_LOCK_MAX_ATTEMPTS) {
    state.lockedUntil = now + VERIFY_LOCK_MS;
    state.failures = 0;
  }
  verifyAttemptState.set(key, state);
}

function clearVerifyFailures(key) {
  verifyAttemptState.delete(key);
}

function signAccessToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRES_IN, issuer: JWT_ISSUER },
  );
}

// POST /api/auth/request-code
router.post('/request-code', requestCodeLimiter, validate(schemas.requestCode), async (req, res) => {
  const email = normalizeEmail(req.body.email);

  try {
    // FIXED: Auto-cleanup expired verification codes to prevent resource
    // exhaustion and stale data accumulation (CWE-459).
    // UNSAFE (before): no cleanup — expired codes accumulated indefinitely,
    // consuming disk space and slowing queries.
    db.prepare(`
      DELETE FROM verification_codes
      WHERE used_at IS NOT NULL
         OR expires_at < datetime('now', '-1 hour')
    `).run();
    const latest = db.prepare(`
      SELECT id, created_at
      FROM verification_codes
      WHERE email = ?
      ORDER BY created_at DESC
      LIMIT 1
    `).get(email);

    if (latest) {
      const lastCreatedAtMs = parseSqliteDatetimeToMs(latest.created_at);
      const remainingMs = VERIFICATION_RESEND_COOLDOWN_MS - (Date.now() - lastCreatedAtMs);
      if (remainingMs > 0) {
        return res.status(429).json({
          error: 'Code recently sent. Please wait before requesting again.',
          retryAfterSec: Math.ceil(remainingMs / 1000),
        });
      }
    }

    const code = generateNumericCode(VERIFICATION_CODE_LENGTH);
    const codeHash = hashCode(code);
    const recordId = randomUUID();
    const expiresAt = toSqliteDatetime(Date.now() + VERIFICATION_CODE_EXPIRES_MS);

    db.prepare(`
      INSERT INTO verification_codes (id, email, code_hash, expires_at)
      VALUES (?, ?, ?, ?)
    `).run(recordId, email, codeHash, expiresAt);

    try {
      await sendVerificationCode({
        to: email,
        code,
        expiresMinutes: Math.max(1, Math.round(VERIFICATION_CODE_EXPIRES_MS / 60000)),
      });
    } catch (mailErr) {
      db.prepare('DELETE FROM verification_codes WHERE id = ?').run(recordId);
      console.error('[AUTH REQUEST CODE EMAIL]', mailErr.message);
      return res.status(500).json({ error: 'Could not send verification code' });
    }

    logAction({
      action: 'AUTH_CODE_SENT',
      actorEmail: email,
      entity: 'auth',
      entityId: recordId,
      ip: req.ip,
    });

    return res.json({
      message: 'If this email can receive messages, a verification code was sent.',
      expiresInSec: Math.floor(VERIFICATION_CODE_EXPIRES_MS / 1000),
      resendInSec: Math.floor(VERIFICATION_RESEND_COOLDOWN_MS / 1000),
    });
  } catch (err) {
    console.error('[AUTH REQUEST CODE]', err.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/auth/verify-code
router.post('/verify-code', verifyCodeLimiter, validate(schemas.verifyCode), (req, res) => {
  const email = normalizeEmail(req.body.email);
  const providedCodeHash = hashCode(String(req.body.code));
  const attemptKey = makeAttemptKey(req, email);

  const lockState = isVerifyLocked(attemptKey);
  if (lockState.locked) {
    return res.status(429).json({
      error: 'Too many failed verification attempts. Try again later.',
      retryAfterSec: lockState.retryAfterSec,
    });
  }

  try {
    const record = db.prepare(`
      SELECT id, code_hash, expires_at
      FROM verification_codes
      WHERE email = ? AND used_at IS NULL
      ORDER BY created_at DESC
      LIMIT 1
    `).get(email);

    if (!record) {
      registerVerifyFailure(attemptKey);
      logAction({ action: 'AUTH_CODE_VERIFY_FAILED', actorEmail: email, ip: req.ip });
      return res.status(401).json({ error: 'Invalid or expired verification code' });
    }

    const expiresAtMs = parseSqliteDatetimeToMs(record.expires_at);
    if (Date.now() > expiresAtMs) {
      db.prepare("UPDATE verification_codes SET used_at = datetime('now') WHERE id = ?").run(record.id);
      registerVerifyFailure(attemptKey);
      logAction({ action: 'AUTH_CODE_EXPIRED', actorEmail: email, ip: req.ip });
      return res.status(401).json({ error: 'Invalid or expired verification code' });
    }

    if (!secureEqualHex(record.code_hash, providedCodeHash)) {
      registerVerifyFailure(attemptKey);
      logAction({ action: 'AUTH_CODE_VERIFY_FAILED', actorEmail: email, ip: req.ip });
      return res.status(401).json({ error: 'Invalid or expired verification code' });
    }

    clearVerifyFailures(attemptKey);

    db.prepare("UPDATE verification_codes SET used_at = datetime('now') WHERE id = ?").run(record.id);

    const user = db.prepare(`
      SELECT id, email, full_name, role, is_active
      FROM users
      WHERE email = ?
    `).get(email);

    if (user && !user.is_active) {
      logAction({ action: 'AUTH_USER_INACTIVE', actorEmail: email, userId: user.id, ip: req.ip });
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (!user) {
      // UNSAFE (before):
      // const registrationToken = jwt.sign({ purpose: 'complete-signup', email }, process.env.JWT_SECRET, ...)
      // FIXED: bind token to client fingerprint to reduce replay risk on stolen token.
      const registrationToken = jwt.sign(
        { purpose: 'complete-signup', email, client_fp: makeClientFingerprint(req) },
        process.env.JWT_SECRET,
        { expiresIn: REGISTRATION_TOKEN_EXPIRES_IN, issuer: JWT_ISSUER },
      );

      logAction({ action: 'AUTH_CODE_VERIFIED_NEW_USER', actorEmail: email, ip: req.ip });
      return res.json({
        requires_profile: true,
        registration_token: registrationToken,
      });
    }

    const token = signAccessToken(user);

    logAction({
      action: 'AUTH_CODE_VERIFIED',
      actorEmail: user.email,
      userId: user.id,
      ip: req.ip,
    });

    return res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
      },
    });
  } catch (err) {
    console.error('[AUTH VERIFY CODE]', err.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/auth/complete-signup
router.post('/complete-signup', completeSignupLimiter, validate(schemas.completeSignup), (req, res) => {
  const { registration_token: registrationToken, full_name: fullName } = req.body;

  try {
    const decoded = jwt.verify(registrationToken, process.env.JWT_SECRET, { issuer: JWT_ISSUER });
    // UNSAFE (before):
    // if (decoded.purpose !== 'complete-signup' || !decoded.email) { ... }
    // FIXED: also validate fingerprint binding to request context.
    if (decoded.purpose !== 'complete-signup' || !decoded.email || !decoded.client_fp) {
      return res.status(401).json({ error: 'Invalid registration token' });
    }
    if (decoded.client_fp !== makeClientFingerprint(req)) {
      return res.status(401).json({ error: 'Invalid registration token' });
    }

    const email = normalizeEmail(decoded.email);
    let user = db.prepare(`
      SELECT id, email, full_name, role, is_active
      FROM users
      WHERE email = ?
    `).get(email);

    if (!user) {
      const userId = randomUUID();
      db.prepare(`
        INSERT INTO users (id, email, full_name, role)
        VALUES (?, ?, ?, 'registrar')
      `).run(userId, email, fullName);

      user = {
        id: userId,
        email,
        full_name: fullName,
        role: 'registrar',
        is_active: 1,
      };

      logAction({
        action: 'SIGNUP_COMPLETED',
        actorEmail: email,
        userId,
        entity: 'user',
        entityId: userId,
        ip: req.ip,
      });
    }

    if (!user.is_active) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const token = signAccessToken(user);

    return res.status(201).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
      },
    });
  } catch {
    return res.status(401).json({ error: 'Invalid registration token' });
  }
});

// POST /api/auth/logout
router.post('/logout', verifyToken, (req, res) => {
  logAction({
    userId: req.user.id,
    actorEmail: req.user.email,
    action: 'LOGOUT',
    ip: req.ip,
  });

  res.json({ message: 'Logged out successfully' });
});

// GET /api/auth/me
router.get('/me', verifyToken, (req, res) => {
  const user = db
    .prepare('SELECT id, email, full_name, role, created_at FROM users WHERE id = ?')
    .get(req.user.id);

  if (!user) return res.status(404).json({ error: 'User not found' });
  return res.json(user);
});

module.exports = router;
