'use strict';

require('dotenv').config();

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('[STARTUP] JWT_SECRET is missing or too short (min 32 chars). Aborting.');
  process.exit(1);
}

const express = require('express');
const helmet  = require('helmet');
const cors    = require('cors');
const { generalLimiter } = require('./middleware/rateLimiter');


const authRoutes        = require('./routes/auth');
const patientRoutes     = require('./routes/patients');
const appointmentRoutes = require('./routes/appointments');
const reportRoutes      = require('./routes/reports');

const app = express();


app.use(helmet());

app.use(cors({
  origin:         process.env.CORS_ORIGIN || 'http://localhost:5173',
  methods:        ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(express.json({ limit: '50kb' }));

app.use('/api', generalLimiter);

app.use('/api/auth',         authRoutes);
app.use('/api/patients',     patientRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/reports',      reportRoutes);


app.get('/health', (_req, res) => res.json({ status: 'ok' }));


app.use((_req, res) => res.status(404).json({ error: 'Not found' }));


app.use((err, _req, res, _next) => {
  console.error('[UNHANDLED]', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = parseInt(process.env.PORT) || 3001;
app.listen(PORT, () => {
  console.log(`[Healthcare MVP] Backend running on http://localhost:${PORT}`);
  console.log(`[Healthcare MVP] Environment: ${process.env.NODE_ENV}`);
});

module.exports = app;
