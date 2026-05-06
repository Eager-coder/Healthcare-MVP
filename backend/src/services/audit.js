'use strict';

const { randomUUID } = require('crypto');
const db = require('../config/db');

// these fields must NEVER appear in audit logs
const SENSITIVE_KEYS = ['password', 'password_hash', 'token', 'secret', 'key', 'iin', 'phone'];

/**
 * Sanitize an object before writing to audit_log.
 * Replaces sensitive field values with '[REDACTED]'.
 */
function sanitizeForLog(obj) {
  if (typeof obj !== 'object' || obj === null) return obj;
  const result = {};
  for (const [k, v] of Object.entries(obj)) {
    const lk = k.toLowerCase();
    if (SENSITIVE_KEYS.some((s) => lk.includes(s))) {
      result[k] = '[REDACTED]';
    } else {
      result[k] = v;
    }
  }
  return result;
}

const insertLog = db.prepare(`
  INSERT INTO audit_log (id, user_id, actor_email, action, entity, entity_id, ip, details)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);

/**
 * Write a critical action to the audit log.
 * @param {object} opts
 * @param {string} [opts.userId]
 * @param {string} [opts.actorEmail]
 * @param {string}  opts.action   - e.g. 'LOGIN_SUCCESS', 'VIEW_PATIENT_CARD'
 * @param {string} [opts.entity]  - e.g. 'patient', 'appointment'
 * @param {string} [opts.entityId]
 * @param {string} [opts.ip]
 * @param {object} [opts.details] - additional context (will be sanitized)
 */
function logAction({ userId, actorEmail, action, entity, entityId, ip, details } = {}) {
  try {
    const safeDetails = details ? JSON.stringify(sanitizeForLog(details)) : null;
    insertLog.run(
      randomUUID(),
      userId   || null,
      actorEmail || null,
      action,
      entity   || null,
      entityId || null,
      ip       || null,
      safeDetails,
    );
  } catch (err) {
    // Audit failures must not crash the application
    console.error('[AUDIT ERROR]', err.message);
  }
}

module.exports = { logAction };
