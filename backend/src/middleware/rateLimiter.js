'use strict';

const rateLimit = require('express-rate-limit');

/**
 * verifyCodeLimiter — strict limiter for verification attempts.
 * 5 attempts per 10 minutes per email+IP to limit brute-force.
 */
const verifyCodeLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const email = String(req.body?.email || '').toLowerCase().trim();
    return `${email}:${req.ip}`;
  },
  message: { error: 'Too many verification attempts. Please try again later.' },
});

/**
 * requestCodeLimiter — limits code delivery requests.
 * 10 requests per 15 minutes per email+IP.
 */
const requestCodeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const email = String(req.body?.email || '').toLowerCase().trim();
    return `${email}:${req.ip}`;
  },
  message: { error: 'Too many code requests. Please try again in 15 minutes.' },
});

/**
 * completeSignupLimiter — profile completion limiter.
 */
const completeSignupLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again later.' },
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

module.exports = { requestCodeLimiter, verifyCodeLimiter, completeSignupLimiter, generalLimiter };
