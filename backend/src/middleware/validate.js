'use strict';

const Joi = require('joi');

/**
 * Validation middleware factory.
 * Validates req.body against a Joi schema.
 * stripUnknown: removes extra fields (prevents mass assignment).
 */
function validate(schema) {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });
    if (error) {
      const details = error.details.map((d) => d.message);
      return res.status(400).json({ error: 'Validation error', details });
    }
    req.body = value; // Use sanitized/stripped value
    next();
  };
}

// ── Shared sub-schemas ──────────────────────────────────────────────────────
const uuidSchema = Joi.string().uuid({ version: 'uuidv4' });

// ── Route schemas ───────────────────────────────────────────────────────────
const schemas = {
  login: Joi.object({
    username: Joi.string().pattern(/^[A-Za-z0-9_]+$/).min(3).max(50).required()
      .messages({ 'string.pattern.base': 'username must contain only letters, numbers, or underscore' }),
    password: Joi.string().min(6).max(100).required(),
  }),

  register: Joi.object({
    username: Joi.string().pattern(/^[A-Za-z0-9_]+$/).min(3).max(50).required()
      .messages({ 'string.pattern.base': 'username must contain only letters, numbers, or underscore' }),
    password: Joi.string().min(8).max(100).required(),
    full_name: Joi.string().min(2).max(200)
      .pattern(/^[\p{L}\s\-']+$/u).required()
      .messages({ 'string.pattern.base': 'full_name must contain only letters, spaces, hyphens' }),
    role: Joi.string().valid('doctor', 'registrar').default('registrar'),
  }),

  createPatient: Joi.object({
    full_name:  Joi.string().min(2).max(200)
                  .pattern(/^[\p{L}\s\-']+$/u).required()
                  .messages({ 'string.pattern.base': 'full_name must contain only letters, spaces, hyphens' }),
    birth_date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required()
                  .messages({ 'string.pattern.base': 'birth_date must be YYYY-MM-DD' }),
    iin:        Joi.string().length(12).pattern(/^\d{12}$/).required()
                  .messages({ 'string.pattern.base': 'IIN must be exactly 12 digits' }),
    phone:      Joi.string().pattern(/^\+?[\d\s\-()]{7,20}$/).optional()
                  .messages({ 'string.pattern.base': 'Invalid phone format' }),
    address:    Joi.string().max(500).optional(),
    blood_type: Joi.string().valid('A+','A-','B+','B-','AB+','AB-','O+','O-').optional(),
  }),

  createAppointment: Joi.object({
    patient_id: uuidSchema.required(),
    doctor_id:  uuidSchema.required(),
    visit_date: Joi.string().isoDate().required(),
    complaint:  Joi.string().min(3).max(2000).required(),
    notes:      Joi.string().max(2000).optional(),
  }),

  updateAppointment: Joi.object({
    diagnosis: Joi.string().min(3).max(2000).optional(),
    status:    Joi.string().valid('scheduled','in_progress','completed','cancelled').optional(),
    notes:     Joi.string().max(2000).optional(),
  }).min(1), // at least one field required

  createPrescription: Joi.object({
    medication:    Joi.string().min(2).max(200).required(),
    dosage:        Joi.string().min(1).max(200).required(),
    duration_days: Joi.number().integer().min(1).max(365).required(),
    instructions:  Joi.string().max(1000).optional(),
  }),
};

module.exports = { validate, schemas };
