'use strict';

const express  = require('express');
const bcrypt   = require('bcryptjs');
const jwt      = require('jsonwebtoken');
const { randomUUID } = require('crypto');
const db       = require('../config/db');
const { verifyToken }        = require('../middleware/auth');
const { validate, schemas }  = require('../middleware/validate');
const { loginLimiter }       = require('../middleware/rateLimiter');
const { logAction }          = require('../services/audit');

const router = express.Router();

// ── POST /api/auth/register 
router.post('/register', validate(schemas.register), async (req, res) => {
  const { username, password, full_name, role } = req.body;

  try {
    const existing = db
      .prepare('SELECT id FROM users WHERE username = ?')
      .get(username);
    if (existing) {
      return res.status(409).json({ error: 'Username already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const userId = randomUUID();

    db.prepare(`
      INSERT INTO users (id, username, password_hash, full_name, role)
      VALUES (?, ?, ?, ?, ?)
    `).run(userId, username, passwordHash, full_name, role);

    logAction({
      userId,
      username,
      action: 'REGISTER_SUCCESS',
      entity: 'user',
      entityId: userId,
      ip: req.ip,
      details: { role },
    });

    res.status(201).json({
      message: 'Account created successfully',
      user: { id: userId, username, full_name, role },
    });
  } catch (err) {
    console.error('[AUTH REGISTER]', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── POST /api/auth/login 
router.post('/login', loginLimiter, validate(schemas.login), async (req, res) => {
  const { username, password } = req.body;

  try {
    const user = db
      .prepare('SELECT id, username, password_hash, full_name, role, is_active FROM users WHERE username = ?')
      .get(username);

    // Always run bcrypt regardless of whether user exists
    // (prevents username enumeration via timing attack)
    const DUMMY_HASH = '$2a$12$invalid.hash.to.prevent.timing.attack.AAAAAAAAAAAAAAAAAAA';
    const hash = user ? user.password_hash : DUMMY_HASH;
    const valid = await bcrypt.compare(password, hash);

    if (!user || !valid || !user.is_active) {
      logAction({ action: 'LOGIN_FAILED', ip: req.ip, details: { username } });
      // Generic message — do not reveal whether username exists
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { sub: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '1h', issuer: 'healthcare-mvp' },
    );

    logAction({
      userId:   user.id,
      username: user.username,
      action:   'LOGIN_SUCCESS',
      ip:       req.ip,
    });

    res.json({
      token,
      user: {
        id:        user.id,
        username:  user.username,
        full_name: user.full_name,
        role:      user.role,
      },
    });
  } catch (err) {
    // Log server errors but send generic message to client
    console.error('[AUTH LOGIN]', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── POST /api/auth/logout 
router.post('/logout', verifyToken, (req, res) => {
  logAction({
    userId:   req.user.id,
    username: req.user.username,
    action:   'LOGOUT',
    ip:       req.ip,
  });
  // Stateless JWT: client must discard the token on its end
  res.json({ message: 'Logged out successfully' });
});

// ── GET /api/auth/me ────────────────────────────────────────────────────────
router.get('/me', verifyToken, (req, res) => {
  const user = db
    .prepare('SELECT id, username, full_name, role, created_at FROM users WHERE id = ?')
    .get(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user); // password_hash not selected → never leaked
});

module.exports = router;
