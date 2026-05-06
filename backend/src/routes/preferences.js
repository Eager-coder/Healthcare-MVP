'use strict';

const express  = require('express');
const db       = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validate');
const { logAction }  = require('../services/audit');

const router = express.Router();
router.use(verifyToken);

// Allowlist of safe preference keys the user may set
const ALLOWED_PREF_KEYS = new Set([
  'theme', 'language', 'notifications_enabled', 'items_per_page',
]);

const ALLOWED_PREF_VALUES = {
  theme:                 ['light', 'dark', 'system'],
  language:              ['ru', 'kk', 'en'],
  notifications_enabled: ['true', 'false'],
  items_per_page:        ['10', '20', '50'],
};

// ── GET /api/auth/preferences
router.get('/', (req, res) => {
  const rows = db.prepare(
    'SELECT pref_key, pref_value FROM user_preferences WHERE user_id = ?'
  ).all(req.user.id);

  const prefs = {};
  for (const row of rows) {
    prefs[row.pref_key] = row.pref_value;
  }
  res.json({ preferences: prefs });
});

// ── PATCH /api/auth/preferences ─────────────────────────────────────────────

// UNSAFE (before):
// Prototype Pollution / Mass Assignment — arbitrary keys from user input
// are merged into the preferences object without validation, allowing
// __proto__, constructor, or other dangerous keys to be injected.
//
// router.patch('/', (req, res) => {
//   const prefs = req.body.preferences;  // no validation
//   // Dangerous: Object.assign allows __proto__ pollution
//   const merged = Object.assign({}, currentPrefs, prefs);
//   for (const [key, value] of Object.entries(merged)) {
//     db.prepare('INSERT OR REPLACE INTO user_preferences (user_id, pref_key, pref_value) VALUES (?, ?, ?)')
//       .run(req.user.id, key, String(value));
//   }
//   res.json({ preferences: merged });
// });

// FIXED: allowlist validation for both keys and values prevents prototype pollution
// and mass assignment. Only known, safe keys with enumerated values are accepted.
router.patch('/', validate(schemas.updatePreferences), (req, res) => {
  const prefs = req.body.preferences;

  // Validate each key against allowlist
  const sanitized = {};
  for (const [key, value] of Object.entries(prefs)) {
    // Skip any key not in the allowlist (blocks __proto__, constructor, etc.)
    if (!ALLOWED_PREF_KEYS.has(key)) continue;
    const strValue = String(value);
    // Validate value against enumerated options
    if (ALLOWED_PREF_VALUES[key] && !ALLOWED_PREF_VALUES[key].includes(strValue)) continue;
    sanitized[key] = strValue;
  }

  if (Object.keys(sanitized).length === 0) {
    return res.status(400).json({ error: 'No valid preferences provided' });
  }

  const upsert = db.prepare(`
    INSERT INTO user_preferences (user_id, pref_key, pref_value)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id, pref_key) DO UPDATE SET pref_value = excluded.pref_value
  `);

  const tx = db.transaction(() => {
    for (const [key, value] of Object.entries(sanitized)) {
      upsert.run(req.user.id, key, value);
    }
  });
  tx();

  logAction({
    userId:     req.user.id,
    actorEmail: req.user.email,
    action:     'UPDATE_PREFERENCES',
    entity:     'user_preferences',
    ip:         req.ip,
    details:    { keys: Object.keys(sanitized) },
  });

  res.json({ preferences: sanitized, message: 'Preferences updated' });
});

module.exports = router;
