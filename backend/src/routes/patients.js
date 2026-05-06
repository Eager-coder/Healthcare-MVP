'use strict';

const express  = require('express');
const { randomUUID } = require('crypto');
const db       = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');
const { validate, schemas }        = require('../middleware/validate');
const { logAction }                = require('../services/audit');

const router = express.Router();
router.use(verifyToken);

// ── UUID format guard helper ────────────────────────────────────────────────
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function isValidUUID(s) { return UUID_RE.test(s); }

// ── GET /api/patients ───────────────────────────────────────────────────────
router.get('/', requireRole('admin', 'registrar', 'doctor'), (req, res) => {
  const page   = Math.max(1, parseInt(req.query.page)  || 1);
  const limit  = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20));
  const offset = (page - 1) * limit;
  // Sanitize search: cap length, use LIKE with bound param (no string concat)
  const raw    = req.query.search ? String(req.query.search).slice(0, 100) : '';
  const search = `%${raw}%`;

  const patients = db.prepare(`
    SELECT id, full_name, birth_date, blood_type, created_at
    FROM patients
    WHERE full_name LIKE ?
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?
  `).all(search, limit, offset);

  const { count: total } = db
    .prepare('SELECT COUNT(*) as count FROM patients WHERE full_name LIKE ?')
    .get(search);

  res.json({ patients, total, page, limit });
});

// ── GET /api/patients/:id ───────────────────────────────────────────────────
router.get('/:id', requireRole('admin', 'registrar', 'doctor'), (req, res) => {
  const { id } = req.params;
  if (!isValidUUID(id)) return res.status(400).json({ error: 'Invalid patient ID format' });

  const patient = db.prepare(`
    SELECT p.id, p.full_name, p.birth_date, p.blood_type, p.phone, p.address,
           p.created_at, u.full_name AS created_by_name
    FROM   patients p
    LEFT JOIN users u ON p.created_by = u.id
    WHERE  p.id = ?
  `).get(id);
  // IIN intentionally excluded from API response (sensitive PII)

  if (!patient) return res.status(404).json({ error: 'Patient not found' });

  // Object-level authorization: doctors see only their own appointments
  let appointments;
  if (req.user.role === 'doctor') {
    appointments = db.prepare(`
      SELECT id, visit_date, diagnosis, status, created_at
      FROM   appointments
      WHERE  patient_id = ? AND doctor_id = ?
      ORDER  BY visit_date DESC
    `).all(id, req.user.id);
  } else {
    appointments = db.prepare(`
      SELECT a.id, a.visit_date, a.diagnosis, a.status, a.created_at,
             u.full_name AS doctor_name
      FROM   appointments a
      LEFT JOIN users u ON a.doctor_id = u.id
      WHERE  a.patient_id = ?
      ORDER  BY a.visit_date DESC
    `).all(id);
  }

  logAction({
    userId:   req.user.id,
    actorEmail: req.user.email,
    action:   'VIEW_PATIENT_CARD',
    entity:   'patient',
    entityId: id,
    ip:       req.ip,
  });

  res.json({ ...patient, appointments });
});

// ── POST /api/patients ──────────────────────────────────────────────────────
router.post('/', requireRole('admin', 'registrar'), validate(schemas.createPatient), (req, res) => {
  const { full_name, birth_date, iin, phone, address, blood_type } = req.body;

  const existing = db.prepare('SELECT id FROM patients WHERE iin = ?').get(iin);
  if (existing) {
    // Generic message — do not leak which IIN already exists
    return res.status(409).json({ error: 'A patient with this IIN already exists' });
  }

  const id = randomUUID();
  db.prepare(`
    INSERT INTO patients (id, full_name, birth_date, iin, phone, address, blood_type, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, full_name, birth_date, iin, phone || null, address || null, blood_type || null, req.user.id);

  logAction({
    userId:   req.user.id,
    actorEmail: req.user.email,
    action:   'CREATE_PATIENT',
    entity:   'patient',
    entityId: id,
    ip:       req.ip,
    // IIN is REDACTED automatically by sanitizeForLog
    details:  { full_name, iin },
  });

  res.status(201).json({ id, message: 'Patient registered successfully' });
});

// ── DELETE /api/patients/:id ────────────────────────────────────────────────

// UNSAFE (before):
// Missing object-level authorization — any authenticated user (even a doctor
// with read-only intent) could delete any patient record. No ownership or
// role check, no audit trail for destructive operations.
//
// router.delete('/:id', (req, res) => {
//   const { id } = req.params;
//   db.prepare('DELETE FROM patients WHERE id = ?').run(id);
//   res.json({ message: 'Patient deleted' });
// });

// FIXED: strict role check (admin only) + UUID validation + existence check
// + cascade safety + full audit logging for destructive operations.
router.delete('/:id', requireRole('admin'), (req, res) => {
  const { id } = req.params;
  if (!isValidUUID(id)) return res.status(400).json({ error: 'Invalid patient ID format' });

  const patient = db.prepare('SELECT id, full_name FROM patients WHERE id = ?').get(id);
  if (!patient) return res.status(404).json({ error: 'Patient not found' });

  // Check for linked appointments before deletion
  const linkedAppts = db.prepare(
    'SELECT COUNT(*) as count FROM appointments WHERE patient_id = ?'
  ).get(id);
  if (linkedAppts.count > 0) {
    return res.status(409).json({
      error: 'Cannot delete patient with existing appointments. Cancel or remove appointments first.',
    });
  }

  db.prepare('DELETE FROM patients WHERE id = ?').run(id);

  logAction({
    userId:     req.user.id,
    actorEmail: req.user.email,
    action:     'DELETE_PATIENT',
    entity:     'patient',
    entityId:   id,
    ip:         req.ip,
    details:    { deleted_name: patient.full_name },
  });

  res.json({ message: 'Patient deleted successfully' });
});

module.exports = router;
