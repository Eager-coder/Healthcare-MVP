'use strict';

/**
 * seed.js — Populates the database with test data.
 * Run: node seed.js
 */

require('dotenv').config();
const { randomUUID } = require('crypto');
const db = require('./src/config/db');

async function seed() {
  console.log('Seeding database...');

  // Clear in FK-safe order
  db.exec(`
    DELETE FROM audit_log;
    DELETE FROM prescriptions;
    DELETE FROM appointments;
    DELETE FROM patients;
    DELETE FROM users;
  `);

  // ── Users ──────────────────────────────────────────────────────────────────
  const adminId      = randomUUID();
  const doctorId1    = randomUUID();
  const doctorId2    = randomUUID();
  const registrarId  = randomUUID();

  const insertUser = db.prepare(`
    INSERT INTO users (id, email, full_name, role)
    VALUES (?, ?, ?, ?)
  `);

  insertUser.run(adminId,     'admin@medis.local',     'Администратор Системы',    'admin');
  insertUser.run(doctorId1,   'seitkali@medis.local',  'Сейткали Берік Ержанович', 'doctor');
  insertUser.run(doctorId2,   'bekova@medis.local',    'Бекова Жанна Маратовна',   'doctor');
  insertUser.run(registrarId, 'registrar@medis.local', 'Ахметова Айгүл Серікқызы', 'registrar');

  // ── Patients ───────────────────────────────────────────────────────────────
  const patientId1 = randomUUID();
  const patientId2 = randomUUID();
  const patientId3 = randomUUID();

  const insertPatient = db.prepare(`
    INSERT INTO patients (id, full_name, birth_date, iin, phone, address, blood_type, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertPatient.run(patientId1, 'Нурмаков Арман Болатович',      '1985-03-15', '850315301234', '+7 701 234 5678', 'г. Алматы, ул. Абая, 1',        'A+', registrarId);
  insertPatient.run(patientId2, 'Джаксыбекова Айым Маратовна',   '1992-07-22', '920722401567', '+7 702 345 6789', 'г. Алматы, ул. Достык, 25',      'O-', registrarId);
  insertPatient.run(patientId3, 'Нуратдинов Тимур Ерланович',    '1978-11-08', '781108300987', '+7 705 456 7890', 'г. Алматы, пр. Назарбаева, 100', 'B+', registrarId);

  // ── Appointments ───────────────────────────────────────────────────────────
  const apptId1 = randomUUID();
  const apptId2 = randomUUID();
  const apptId3 = randomUUID();

  const insertAppt = db.prepare(`
    INSERT INTO appointments (id, patient_id, doctor_id, visit_date, complaint, diagnosis, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertAppt.run(apptId1, patientId1, doctorId1, '2026-04-08T09:00:00', 'Головная боль, повышенная температура до 38.6°C', 'ОРВИ, J06.9', 'completed', 'Рекомендован постельный режим 3 дня');
  insertAppt.run(apptId2, patientId2, doctorId1, '2026-04-11T10:30:00', 'Боль в животе, тошнота после еды', null, 'scheduled', null);
  insertAppt.run(apptId3, patientId3, doctorId2, '2026-04-10T14:00:00', 'Боль в грудной клетке при физической нагрузке', 'Стенокардия напряжения, I20.8', 'in_progress', 'Направлен на ЭКГ и УЗИ сердца');

  // ── Prescriptions ──────────────────────────────────────────────────────────
  const insertPresc = db.prepare(`
    INSERT INTO prescriptions (id, appointment_id, doctor_id, medication, dosage, duration_days, instructions)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertPresc.run(randomUUID(), apptId1, doctorId1, 'Парацетамол',  '500 мг',   5,  'Принимать при температуре выше 38.5°C, не более 4 таблеток в сутки');
  insertPresc.run(randomUUID(), apptId1, doctorId1, 'Ибупрофен',   '200 мг',   3,  'Принимать после еды 3 раза в сутки');
  insertPresc.run(randomUUID(), apptId3, doctorId2, 'Нитроглицерин', '0.5 мг',  30, 'Под язык при приступе, не более 3 таблеток с интервалом 5 минут');

  // ── Audit log entries ──────────────────────────────────────────────────────
  const insertLog = db.prepare(`
    INSERT INTO audit_log (id, user_id, actor_email, action, entity, entity_id, ip, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now', ?))
  `);

  insertLog.run(randomUUID(), registrarId, 'registrar@medis.local', 'CREATE_PATIENT',    'patient',     patientId1, '127.0.0.1', '-5 minutes');
  insertLog.run(randomUUID(), registrarId, 'registrar@medis.local', 'CREATE_PATIENT',    'patient',     patientId2, '127.0.0.1', '-4 minutes');
  insertLog.run(randomUUID(), doctorId1,   'seitkali@medis.local',  'AUTH_CODE_VERIFIED','auth',        null,       '127.0.0.1', '-3 minutes');
  insertLog.run(randomUUID(), doctorId1,   'seitkali@medis.local',  'VIEW_PATIENT_CARD', 'patient',     patientId1, '127.0.0.1', '-2 minutes');
  insertLog.run(randomUUID(), doctorId1,   'seitkali@medis.local',  'CREATE_APPOINTMENT','appointment', apptId1,    '127.0.0.1', '-1 minutes');

  console.log('\n✅ Database seeded successfully!\n');
  console.log('Seeded users (email login):');
  console.log('  admin@medis.local');
  console.log('  seitkali@medis.local');
  console.log('  bekova@medis.local');
  console.log('  registrar@medis.local');
}

seed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
