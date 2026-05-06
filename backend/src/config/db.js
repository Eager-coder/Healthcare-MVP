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

function hasLegacyAuthSchema() {
  const cols = db.prepare("PRAGMA table_info('users')").all();
  if (!cols.length) return false;
  const names = cols.map((c) => c.name);
  return names.includes('username') || names.includes('password_hash') || !names.includes('email');
}

if (hasLegacyAuthSchema()) {
  // Local environment hard cutover: rebuild auth-related schema from scratch.
  db.exec(`
    PRAGMA foreign_keys = OFF;
    DROP TABLE IF EXISTS audit_log;
    DROP TABLE IF EXISTS verification_codes;
    DROP TABLE IF EXISTS prescriptions;
    DROP TABLE IF EXISTS appointments;
    DROP TABLE IF EXISTS patients;
    DROP TABLE IF EXISTS users;
    PRAGMA foreign_keys = ON;
  `);
}


db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id          TEXT PRIMARY KEY,
    email       TEXT UNIQUE NOT NULL,
    full_name   TEXT NOT NULL,
    role        TEXT NOT NULL CHECK(role IN ('admin','doctor','registrar')),
    is_active   INTEGER NOT NULL DEFAULT 1,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS verification_codes (
    id           TEXT PRIMARY KEY,
    email        TEXT NOT NULL,
    code_hash    TEXT NOT NULL,
    expires_at   TEXT NOT NULL,
    used_at      TEXT,
    created_at   TEXT NOT NULL DEFAULT (datetime('now'))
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
    actor_email TEXT,
    action      TEXT NOT NULL,
    entity      TEXT,
    entity_id   TEXT,
    ip          TEXT,
    details     TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS user_preferences (
    user_id    TEXT NOT NULL REFERENCES users(id),
    pref_key   TEXT NOT NULL,
    pref_value TEXT NOT NULL,
    PRIMARY KEY (user_id, pref_key)
  );

  CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments(patient_id);
  CREATE INDEX IF NOT EXISTS idx_appointments_doctor  ON appointments(doctor_id);
  CREATE INDEX IF NOT EXISTS idx_prescriptions_appt   ON prescriptions(appointment_id);
  CREATE INDEX IF NOT EXISTS idx_verification_codes_email ON verification_codes(email);
  CREATE INDEX IF NOT EXISTS idx_verification_codes_expiry ON verification_codes(expires_at);
  CREATE INDEX IF NOT EXISTS idx_audit_log_user       ON audit_log(user_id);
  CREATE INDEX IF NOT EXISTS idx_audit_log_created    ON audit_log(created_at);
`);

module.exports = db;
