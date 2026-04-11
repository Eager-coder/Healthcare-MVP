'use strict';

const express = require('express');
const db      = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');
const { logAction }                = require('../services/audit');

const router = express.Router();
// All report routes require authentication + admin role
router.use(verifyToken, requireRole('admin'));

// ── GET /api/reports/summary ────────────────────────────────────────────────
router.get('/summary', (req, res) => {
  const stats = {
    total_patients:     db.prepare('SELECT COUNT(*) as count FROM patients').get().count,
    total_appointments: db.prepare('SELECT COUNT(*) as count FROM appointments').get().count,
    total_prescriptions:db.prepare('SELECT COUNT(*) as count FROM prescriptions').get().count,
    appointments_by_status: db.prepare(
      'SELECT status, COUNT(*) as count FROM appointments GROUP BY status'
    ).all(),
    top_doctors: db.prepare(`
      SELECT u.full_name, COUNT(a.id) as appointment_count
      FROM   users u
      LEFT JOIN appointments a ON u.id = a.doctor_id
      WHERE  u.role = 'doctor'
      GROUP  BY u.id
      ORDER  BY appointment_count DESC
      LIMIT  10
    `).all(),
    recent_registrations: db.prepare(`
      SELECT id, full_name, birth_date, blood_type, created_at
      FROM   patients
      ORDER  BY created_at DESC
      LIMIT  10
    `).all(),
  };

  logAction({
    userId:   req.user.id,
    username: req.user.username,
    action:   'VIEW_REPORT_SUMMARY',
    entity:   'report',
    entityId: 'summary',
    ip:       req.ip,
  });

  res.json(stats);
});

// ── GET /api/reports/audit ──────────────────────────────────────────────────
router.get('/audit', (req, res) => {
  const page   = Math.max(1, parseInt(req.query.page)  || 1);
  const limit  = Math.min(100, Math.max(1, parseInt(req.query.limit) || 50));
  const offset = (page - 1) * limit;

  const logs = db.prepare(`
    SELECT id, username, action, entity, entity_id, ip, details, created_at
    FROM   audit_log
    ORDER  BY created_at DESC
    LIMIT  ? OFFSET ?
  `).all(limit, offset);

  const total = db.prepare('SELECT COUNT(*) as count FROM audit_log').get().count;

  res.json({ logs, total, page, limit });
});

// ── GET /api/reports/users ──────────────────────────────────────────────────
router.get('/users', (req, res) => {
  // Never return password_hash
  const users = db.prepare(`
    SELECT id, username, full_name, role, is_active, created_at
    FROM   users
    ORDER  BY created_at DESC
  `).all();
  res.json({ users });
});

module.exports = router;
