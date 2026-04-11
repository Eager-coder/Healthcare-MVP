'use strict';

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, '../../data');
const DB_PATH = path.join(DATA_DIR, 'healthcare.db');

// Ensure data directory exists (never expose this path via API)
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new Database(DB_PATH);

// Security: Enable WAL mode and enforce foreign keys
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');


db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id          TEXT PRIMARY KEY,
    username    TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name   TEXT NOT NULL,
    role        TEXT NOT NULL CHECK(role IN ('admin','doctor','registrar')),
    is_active   INTEGER NOT NULL DEFAULT 1,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS patients (
    id          TEXT PRIMARY KEY,
    full_name   TEXT NOT NULL,
    birth_date  TEXT NOT NULL,
    iin         TEXT UNIQUE NOT NULL,
    phone       TEXT,
    address     TEXT,
    blood_type  TEXT CHECK(blood_type IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    created_by  TEXT NOT NULL REFERENCES users(id),
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS appointments (
    id          TEXT PRIMARY KEY,
    patient_id  TEXT NOT NULL REFERENCES patients(id),
    doctor_id   TEXT NOT NULL REFERENCES users(id),
    visit_date  TEXT NOT NULL,
    complaint   TEXT NOT NULL,
    diagnosis   TEXT,
    status      TEXT NOT NULL DEFAULT 'scheduled'
                  CHECK(status IN ('scheduled','in_progress','completed','cancelled')),
    notes       TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS prescriptions (
    id              TEXT PRIMARY KEY,
    appointment_id  TEXT NOT NULL REFERENCES appointments(id),
    doctor_id       TEXT NOT NULL REFERENCES users(id),
    medication      TEXT NOT NULL,
    dosage          TEXT NOT NULL,
    duration_days   INTEGER NOT NULL CHECK(duration_days BETWEEN 1 AND 365),
    instructions    TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS audit_log (
    id          TEXT PRIMARY KEY,
    user_id     TEXT,
    username    TEXT,
    action      TEXT NOT NULL,
    entity      TEXT,
    entity_id   TEXT,
    ip          TEXT,
    details     TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments(patient_id);
  CREATE INDEX IF NOT EXISTS idx_appointments_doctor  ON appointments(doctor_id);
  CREATE INDEX IF NOT EXISTS idx_prescriptions_appt   ON prescriptions(appointment_id);
  CREATE INDEX IF NOT EXISTS idx_audit_log_user       ON audit_log(user_id);
  CREATE INDEX IF NOT EXISTS idx_audit_log_created    ON audit_log(created_at);
`);

module.exports = db;
