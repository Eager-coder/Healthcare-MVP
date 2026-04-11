'use strict';

const jwt = require('jsonwebtoken');
const db  = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_ISSUER = 'healthcare-mvp';

/**
 * verifyToken — parses and validates Bearer JWT.
 * Attaches req.user = { id, username, role } on success.
 */
function verifyToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const token = authHeader.slice(7); // Remove 'Bearer ' prefix
  try {
    const decoded = jwt.verify(token, JWT_SECRET, { issuer: JWT_ISSUER });

    const user = db
      .prepare('SELECT id, username, role, is_active FROM users WHERE id = ?')
      .get(decoded.sub);

    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    req.user = { id: user.id, username: user.username, role: user.role };
    next();
  } catch {
    // Never leak JWT error details to the client
    return res.status(401).json({ error: 'Unauthorized' });
  }
}

/**
 * requireRole — role-based access control middleware.
 * Must be used AFTER verifyToken.
 * @param {...string} roles - allowed roles
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    next();
  };
}

module.exports = { verifyToken, requireRole };
