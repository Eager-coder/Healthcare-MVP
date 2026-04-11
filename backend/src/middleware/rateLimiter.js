'use strict';

const rateLimit = require('express-rate-limit');

/**
 * loginLimiter — strict rate limiter for POST /api/auth/login.
 * 5 attempts per 15 minutes per IP to prevent brute-force.
 */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again in 15 minutes.' },
});

/**
 * generalLimiter — general API rate limiter.
 * 200 requests per minute per IP.
 */
const generalLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' },
});

module.exports = { loginLimiter, generalLimiter };
