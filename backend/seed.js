'use strict';

/**
 * seed.js — Populates the database with test data.
 * Run: node seed.js
 */

require('dotenv').config();
const { randomUUID } = require('crypto');
const db = require('./src/config/db');

const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const COMPLAINTS = [
  'Повышенная температура и слабость',
  'Кашель и боль в горле',
  'Боль в пояснице',
  'Головная боль и головокружение',
  'Боль в животе после еды',
  'Одышка при нагрузке',
  'Боль в суставах',
  'Повышенное давление',
  'Боль в грудной клетке',
  'Аллергическая реакция на пыльцу',
];

const DIAGNOSES = [
  'ОРВИ, J06.9',
  'Гастрит, K29.7',
  'Артериальная гипертензия, I10',
  'Миозит, M60.9',
  'Аллергический ринит, J30.1',
  'Остеохондроз, M42.9',
  'Бронхит, J20.9',
  'Стенокардия напряжения, I20.8',
];

const MEDICATIONS = [
  ['Парацетамол', '500 мг'],
  ['Ибупрофен', '200 мг'],
  ['Амоксициллин', '500 мг'],
  ['Омепразол', '20 мг'],
  ['Лоратадин', '10 мг'],
  ['Эналаприл', '5 мг'],
  ['Нимесулид', '100 мг'],
  ['Нитроглицерин', '0.5 мг'],
];

const STREETS = ['Абая', 'Достык', 'Назарбаева', 'Толе би', 'Сатпаева', 'Жарокова', 'Розыбакиева', 'Тимирязева'];
const LAST_NAMES = ['Сагындык', 'Касымов', 'Ахметов', 'Нурмагамбетов', 'Сериков', 'Ермеков', 'Жанабаев', 'Мусин'];
const FIRST_NAMES = ['Алибек', 'Айгерим', 'Диас', 'Мадина', 'Руслан', 'Аружан', 'Темирлан', 'Алина'];
const MIDDLE_NAMES = ['Болатович', 'Ерланович', 'Сериковна', 'Маратовна', 'Нурланович', 'Кайратовна', 'Олегович', 'Армановна'];

function pick(list, i) {
  return list[i % list.length];
}

function makeName(i) {
  return `${pick(LAST_NAMES, i)} ${pick(FIRST_NAMES, i + 3)} ${pick(MIDDLE_NAMES, i + 5)}`;
}

function makeIin(i) {
  return `9${String(10000000000 + i).slice(1)}`;
}

function makeBirthDate(i) {
  const year = 1965 + (i % 35);
  const month = String((i % 12) + 1).padStart(2, '0');
  const day = String((i % 28) + 1).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function makeVisitDate(i) {
  const base = new Date('2026-04-01T08:00:00Z');
  base.setHours(base.getHours() + i * 6);
  return base.toISOString().slice(0, 19);
}

async function seed() {
  console.log('Seeding database...');

  // Clear in FK-safe order
  db.exec(`
    DELETE FROM audit_log;
    DELETE FROM user_preferences;
    DELETE FROM prescriptions;
    DELETE FROM appointments;
    DELETE FROM patients;
    DELETE FROM users;
  `);

  // ── Users ──────────────────────────────────────────────────────────────────
  const adminId      = randomUUID();
  const doctorId1    = randomUUID();
  const doctorId2    = randomUUID();
  const doctorId3    = randomUUID();
  const registrarId  = randomUUID();

  const insertUser = db.prepare(`
    INSERT INTO users (id, email, full_name, role)
    VALUES (?, ?, ?, ?)
  `);

  insertUser.run(adminId,     'admin@medis.local',     'Администратор Системы',    'admin');
  insertUser.run(doctorId1,   'seitkali@medis.local',  'Сейткали Берік Ержанович', 'doctor');
  insertUser.run(doctorId2,   'bekova@medis.local',    'Бекова Жанна Маратовна',   'doctor');
  insertUser.run(doctorId3,   'omarov@medis.local',    'Омаров Нуржан Талгатович', 'doctor');
  insertUser.run(registrarId, 'registrar@medis.local', 'Ахметова Айгүл Серікқызы', 'registrar');

  // ── Patients ───────────────────────────────────────────────────────────────
  const insertPatient = db.prepare(`
    INSERT INTO patients (id, full_name, birth_date, iin, phone, address, blood_type, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const patients = [];
  for (let i = 1; i <= 80; i += 1) {
    const patient = {
      id: randomUUID(),
      fullName: makeName(i),
      birthDate: makeBirthDate(i),
      iin: makeIin(i),
      phone: `+7 70${(i % 10)} ${String(100 + i).slice(-3)} ${String(1000 + i * 7).slice(-4)}`,
      address: `г. Алматы, ул. ${pick(STREETS, i)}, ${10 + (i % 90)}`,
      bloodType: pick(BLOOD_TYPES, i),
    };
    patients.push(patient);
    insertPatient.run(
      patient.id,
      patient.fullName,
      patient.birthDate,
      patient.iin,
      patient.phone,
      patient.address,
      patient.bloodType,
      registrarId,
    );
  }

  // ── Appointments ───────────────────────────────────────────────────────────
  const insertAppt = db.prepare(`
    INSERT INTO appointments (id, patient_id, doctor_id, visit_date, complaint, diagnosis, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const doctorPool = [doctorId1, doctorId2, doctorId3];
  const statuses = ['scheduled', 'in_progress', 'completed', 'cancelled'];
  const appointments = [];
  for (let i = 1; i <= 140; i += 1) {
    const appt = {
      id: randomUUID(),
      patientId: patients[i % patients.length].id,
      doctorId: pick(doctorPool, i),
      visitDate: makeVisitDate(i),
      complaint: pick(COMPLAINTS, i),
      diagnosis: i % 3 === 0 ? pick(DIAGNOSES, i) : null,
      status: pick(statuses, i),
      notes: i % 4 === 0 ? 'Рекомендовано контрольное посещение через 7 дней' : null,
    };
    appointments.push(appt);
    insertAppt.run(
      appt.id,
      appt.patientId,
      appt.doctorId,
      appt.visitDate,
      appt.complaint,
      appt.diagnosis,
      appt.status,
      appt.notes,
    );
  }

  // ── Prescriptions ──────────────────────────────────────────────────────────
  const insertPresc = db.prepare(`
    INSERT INTO prescriptions (id, appointment_id, doctor_id, medication, dosage, duration_days, instructions)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  let prescriptionCount = 0;
  appointments.forEach((appt, i) => {
    if (appt.status === 'scheduled' || i % 5 === 0) return;

    const [medication, dosage] = pick(MEDICATIONS, i);
    insertPresc.run(
      randomUUID(),
      appt.id,
      appt.doctorId,
      medication,
      dosage,
      5 + (i % 20),
      'Принимать согласно назначению врача, после еды',
    );
    prescriptionCount += 1;
  });

  // ── Audit log entries ──────────────────────────────────────────────────────
  const insertLog = db.prepare(`
    INSERT INTO audit_log (id, user_id, actor_email, action, entity, entity_id, ip, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now', ?))
  `);

  const actors = [
    [registrarId, 'registrar@medis.local'],
    [doctorId1, 'seitkali@medis.local'],
    [doctorId2, 'bekova@medis.local'],
    [doctorId3, 'omarov@medis.local'],
    [adminId, 'admin@medis.local'],
  ];
  const actions = [
    'CREATE_PATIENT',
    'VIEW_PATIENT_CARD',
    'CREATE_APPOINTMENT',
    'UPDATE_APPOINTMENT',
    'CREATE_PRESCRIPTION',
    'AUTH_CODE_VERIFIED',
    'EXPORT_REPORT',
  ];

  for (let i = 1; i <= 220; i += 1) {
    const [userId, actorEmail] = pick(actors, i);
    const entityType = i % 2 === 0 ? 'patient' : 'appointment';
    const entityId = entityType === 'patient'
      ? patients[i % patients.length].id
      : appointments[i % appointments.length].id;

    insertLog.run(
      randomUUID(),
      userId,
      actorEmail,
      pick(actions, i),
      entityType,
      entityId,
      `127.0.0.${(i % 200) + 1}`,
      `-${i} minutes`,
    );
  }

  const counts = {
    users: db.prepare('SELECT COUNT(*) AS count FROM users').get().count,
    patients: db.prepare('SELECT COUNT(*) AS count FROM patients').get().count,
    appointments: db.prepare('SELECT COUNT(*) AS count FROM appointments').get().count,
    prescriptions: db.prepare('SELECT COUNT(*) AS count FROM prescriptions').get().count,
    audit: db.prepare('SELECT COUNT(*) AS count FROM audit_log').get().count,
  };
  const totalRows = counts.users + counts.patients + counts.appointments + counts.prescriptions + counts.audit;

  console.log('\n✅ Database seeded successfully!\n');
  console.log('Seeded users (email login):');
  console.log('  admin@medis.local');
  console.log('  seitkali@medis.local');
  console.log('  bekova@medis.local');
  console.log('  omarov@medis.local');
  console.log('  registrar@medis.local');
  console.log('\nRows by table:');
  console.log(`  users: ${counts.users}`);
  console.log(`  patients: ${counts.patients}`);
  console.log(`  appointments: ${counts.appointments}`);
  console.log(`  prescriptions: ${counts.prescriptions}`);
  console.log(`  audit_log: ${counts.audit}`);
  console.log(`  total: ${totalRows}`);
  console.log(`  prescriptions generated: ${prescriptionCount}`);
}

seed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
