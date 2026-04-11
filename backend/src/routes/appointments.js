'use strict';

const express  = require('express');
const { randomUUID } = require('crypto');
const db       = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');
const { validate, schemas }        = require('../middleware/validate');
const { logAction }                = require('../services/audit');

const router = express.Router();
router.use(verifyToken);

// https://uibakery.io/regex-library/uuid
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i; 
function isValidUUID(s) { return UUID_RE.test(s); }

// ── GET /api/appointments ───────────────────────────────────────────────────
router.get('/', requireRole('admin', 'doctor'), (req, res) => {
  const page   = Math.max(1, parseInt(req.query.page)  || 1);
  const limit  = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20));
  const offset = (page - 1) * limit;

  let appointments, total;

  if (req.user.role === 'doctor') {
    // Doctors see ONLY their own appointments (object-level isolation)
    appointments = db.prepare(`
      SELECT a.id, a.visit_date, a.status, a.complaint, a.created_at,
             p.full_name AS patient_name
      FROM   appointments a
      LEFT JOIN patients p ON a.patient_id = p.id
      WHERE  a.doctor_id = ?
      ORDER  BY a.visit_date DESC
      LIMIT ? OFFSET ?
    `).all(req.user.id, limit, offset);
    total = db.prepare('SELECT COUNT(*) as count FROM appointments WHERE doctor_id = ?').get(req.user.id).count;
  } else {
    appointments = db.prepare(`
      SELECT a.id, a.visit_date, a.status, a.complaint, a.created_at,
             p.full_name AS patient_name, u.full_name AS doctor_name
      FROM   appointments a
      LEFT JOIN patients p ON a.patient_id = p.id
      LEFT JOIN users    u ON a.doctor_id  = u.id
      ORDER  BY a.visit_date DESC
      LIMIT ? OFFSET ?
    `).all(limit, offset);
    total = db.prepare('SELECT COUNT(*) as count FROM appointments').get().count;
  }

  res.json({ appointments, total, page, limit });
});

// ── GET /api/appointments/:id ───────────────────────────────────────────────
router.get('/:id', requireRole('admin', 'doctor'), (req, res) => {
  const { id } = req.params;
  if (!isValidUUID(id)) return res.status(400).json({ error: 'Invalid appointment ID format' });

  const appointment = db.prepare(`
    SELECT a.*,
           p.full_name  AS patient_name,
           p.birth_date AS patient_birth_date,
           p.blood_type,
           u.full_name  AS doctor_name
    FROM   appointments a
    LEFT JOIN patients p ON a.patient_id = p.id
    LEFT JOIN users    u ON a.doctor_id  = u.id
    WHERE  a.id = ?
  `).get(id);

  if (!appointment) return res.status(404).json({ error: 'Appointment not found' });

  // Object-level authorization — doctor cannot view another doctor's appointment
  if (req.user.role === 'doctor' && appointment.doctor_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const prescriptions = db.prepare(`
    SELECT id, medication, dosage, duration_days, instructions, created_at
    FROM   prescriptions
    WHERE  appointment_id = ?
    ORDER  BY created_at ASC
  `).all(id);

  logAction({
    userId:   req.user.id,
    username: req.user.username,
    action:   'VIEW_APPOINTMENT',
    entity:   'appointment',
    entityId: id,
    ip:       req.ip,
  });

  res.json({ ...appointment, prescriptions });
});

// ── POST /api/appointments ──────────────────────────────────────────────────
router.post('/', requireRole('admin', 'doctor'), validate(schemas.createAppointment), (req, res) => {
  const { patient_id, doctor_id, visit_date, complaint, notes } = req.body;

  // Doctors can only create appointments assigned to themselves
  if (req.user.role === 'doctor' && doctor_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden: cannot assign appointment to another doctor' });
  }

  const patient = db.prepare('SELECT id FROM patients WHERE id = ?').get(patient_id);
  if (!patient) return res.status(404).json({ error: 'Patient not found' });

  const doctor = db
    .prepare("SELECT id, role FROM users WHERE id = ? AND is_active = 1 AND role = 'doctor'")
    .get(doctor_id);
  if (!doctor) return res.status(400).json({ error: 'Invalid doctor ID' });

  const id = randomUUID();
  db.prepare(`
    INSERT INTO appointments (id, patient_id, doctor_id, visit_date, complaint, notes)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, patient_id, doctor_id, visit_date, complaint, notes || null);

  logAction({
    userId:   req.user.id,
    username: req.user.username,
    action:   'CREATE_APPOINTMENT',
    entity:   'appointment',
    entityId: id,
    ip:       req.ip,
    details:  { patient_id, visit_date },
  });

  res.status(201).json({ id, message: 'Appointment created' });
});

// ── PATCH /api/appointments/:id ─────────────────────────────────────────────
router.patch('/:id', requireRole('admin', 'doctor'), validate(schemas.updateAppointment), (req, res) => {
  const { id } = req.params;
  if (!isValidUUID(id)) return res.status(400).json({ error: 'Invalid appointment ID format' });

  const appointment = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);
  if (!appointment) return res.status(404).json({ error: 'Appointment not found' });

  if (req.user.role === 'doctor' && appointment.doctor_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const { diagnosis, status, notes } = req.body;

  db.prepare(`
    UPDATE appointments
    SET    diagnosis = COALESCE(?, diagnosis),
           status    = COALESCE(?, status),
           notes     = COALESCE(?, notes)
    WHERE  id = ?
  `).run(diagnosis || null, status || null, notes || null, id);

  logAction({
    userId:   req.user.id,
    username: req.user.username,
    action:   'UPDATE_APPOINTMENT',
    entity:   'appointment',
    entityId: id,
    ip:       req.ip,
    details:  { status, diagnosis: diagnosis ? '[SET]' : undefined },
  });

  res.json({ message: 'Appointment updated' });
});

// ── POST /api/appointments/:id/prescriptions ────────────────────────────────
router.post('/:id/prescriptions', requireRole('admin', 'doctor'), validate(schemas.createPrescription), (req, res) => {
  const { id } = req.params;
  if (!isValidUUID(id)) return res.status(400).json({ error: 'Invalid appointment ID format' });

  const appointment = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);
  if (!appointment) return res.status(404).json({ error: 'Appointment not found' });

  if (req.user.role === 'doctor' && appointment.doctor_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const { medication, dosage, duration_days, instructions } = req.body;
  const prescId = randomUUID();

  db.prepare(`
    INSERT INTO prescriptions (id, appointment_id, doctor_id, medication, dosage, duration_days, instructions)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(prescId, id, req.user.id, medication, dosage, duration_days, instructions || null);

  logAction({
    userId:   req.user.id,
    username: req.user.username,
    action:   'CREATE_PRESCRIPTION',
    entity:   'prescription',
    entityId: prescId,
    ip:       req.ip,
    details:  { appointment_id: id, medication },
  });

  res.status(201).json({ id: prescId, message: 'Prescription added' });
});

module.exports = router;
