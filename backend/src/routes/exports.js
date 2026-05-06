'use strict';

const express = require('express');
const path    = require('path');
const fs      = require('fs');
const db      = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');
const { logAction }                = require('../services/audit');

const router = express.Router();
router.use(verifyToken, requireRole('admin'));

// ── Safe export directory ───────────────────────────────────────────────────
const EXPORT_DIR = path.resolve(__dirname, '../../data/exports');
if (!fs.existsSync(EXPORT_DIR)) {
  fs.mkdirSync(EXPORT_DIR, { recursive: true });
}

// Allowlist of permitted export file names
const ALLOWED_EXPORTS = new Set(['patients.csv', 'appointments.csv', 'summary.json']);

// ── Helper: generate CSV content ────────────────────────────────────────────
function generatePatientsCsv() {
  const patients = db.prepare(`
    SELECT id, full_name, birth_date, blood_type, created_at
    FROM patients ORDER BY created_at DESC
  `).all();
  const header = 'id,full_name,birth_date,blood_type,created_at\n';
  const rows = patients.map(p =>
    `${p.id},"${(p.full_name || '').replace(/"/g, '""')}",${p.birth_date || ''},${p.blood_type || ''},${p.created_at}`
  ).join('\n');
  return header + rows;
}

function generateAppointmentsCsv() {
  const appts = db.prepare(`
    SELECT a.id, p.full_name AS patient_name, u.full_name AS doctor_name,
           a.visit_date, a.status, a.complaint, a.created_at
    FROM appointments a
    LEFT JOIN patients p ON a.patient_id = p.id
    LEFT JOIN users    u ON a.doctor_id  = u.id
    ORDER BY a.visit_date DESC
  `).all();
  const header = 'id,patient_name,doctor_name,visit_date,status,complaint,created_at\n';
  const rows = appts.map(a =>
    `${a.id},"${(a.patient_name || '').replace(/"/g, '""')}","${(a.doctor_name || '').replace(/"/g, '""')}",${a.visit_date},${a.status},"${(a.complaint || '').replace(/"/g, '""')}",${a.created_at}`
  ).join('\n');
  return header + rows;
}

function generateSummaryJson() {
  return JSON.stringify({
    total_patients: db.prepare('SELECT COUNT(*) as c FROM patients').get().c,
    total_appointments: db.prepare('SELECT COUNT(*) as c FROM appointments').get().c,
    total_prescriptions: db.prepare('SELECT COUNT(*) as c FROM prescriptions').get().c,
    generated_at: new Date().toISOString(),
  }, null, 2);
}

// ── GET /api/exports/:filename ──────────────────────────────────────────────

// UNSAFE (before):
// Path Traversal vulnerability — user-supplied filename concatenated directly
// with directory path, allowing ../../etc/passwd style attacks.
//
// router.get('/:filename', (req, res) => {
//   const filePath = path.join(EXPORT_DIR, req.params.filename);
//   // No validation — attacker can use ../../../etc/passwd
//   if (fs.existsSync(filePath)) {
//     return res.download(filePath);
//   }
//   // Or generate on the fly using unsanitized filename:
//   const content = generateForFile(req.params.filename);
//   fs.writeFileSync(filePath, content);
//   return res.download(filePath);
// });

// FIXED: allowlist validation + path normalization to prevent path traversal.
router.get('/:filename', (req, res) => {
  const requestedName = req.params.filename;

  // 1. Allowlist check — only known filenames are permitted
  if (!ALLOWED_EXPORTS.has(requestedName)) {
    return res.status(400).json({ error: 'Invalid export filename' });
  }

  // 2. Resolve and verify the path stays within EXPORT_DIR
  const resolvedPath = path.resolve(EXPORT_DIR, requestedName);
  if (!resolvedPath.startsWith(EXPORT_DIR + path.sep) && resolvedPath !== EXPORT_DIR) {
    // Even with allowlist, defense-in-depth: block traversal
    return res.status(403).json({ error: 'Path traversal detected' });
  }

  // 3. Generate content on the fly (streaming for large datasets)
  let content;
  let contentType;
  switch (requestedName) {
    case 'patients.csv':
      content = generatePatientsCsv();
      contentType = 'text/csv; charset=utf-8';
      break;
    case 'appointments.csv':
      content = generateAppointmentsCsv();
      contentType = 'text/csv; charset=utf-8';
      break;
    case 'summary.json':
      content = generateSummaryJson();
      contentType = 'application/json; charset=utf-8';
      break;
    default:
      return res.status(400).json({ error: 'Unknown export type' });
  }

  // 4. Write to safe location, then send
  fs.writeFileSync(resolvedPath, content, 'utf-8');

  logAction({
    userId:     req.user.id,
    actorEmail: req.user.email,
    action:     'EXPORT_FILE',
    entity:     'export',
    entityId:   requestedName,
    ip:         req.ip,
  });

  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${requestedName}"`);
  return res.send(content);
});

module.exports = router;
