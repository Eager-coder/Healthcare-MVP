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
const exportRoutes      = require('./routes/exports');
const preferenceRoutes  = require('./routes/preferences');

const app = express();

// UNSAFE (before):
// app.use(helmet());
// FIXED: stricter security headers + CSP to reduce XSS impact.
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'", process.env.CORS_ORIGIN || 'http://localhost:5173'],
    },
  },
  crossOriginResourcePolicy: { policy: 'same-site' },
}));

app.use(cors({
  origin:         process.env.CORS_ORIGIN || 'http://localhost:5173',
  methods:        ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// UNSAFE (before):
// No CSRF guard for state-changing requests.
// FIXED: explicit origin verification for mutating methods.
const TRUSTED_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';
app.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.get('origin');
    // Requests without Origin are allowed for non-browser clients.
    if (origin && origin !== TRUSTED_ORIGIN) {
      return res.status(403).json({ error: 'Blocked by CSRF origin policy' });
    }
  }
  return next();
});

app.use(express.json({ limit: '50kb' }));

app.use('/api', generalLimiter);

app.use('/api/auth',         authRoutes);
app.use('/api/patients',     patientRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/reports',      reportRoutes);
app.use('/api/exports',      exportRoutes);
app.use('/api/auth/preferences', preferenceRoutes);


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
