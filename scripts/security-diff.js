'use strict';

const fs = require('fs');
const path = require('path');

function readJson(p) {
  return JSON.parse(fs.readFileSync(path.resolve(process.cwd(), p), 'utf8'));
}

function getAuditTotal(file) {
  const j = readJson(file);
  return j?.metadata?.vulnerabilities?.total ?? 0;
}

function getSastTotal(file) {
  const j = readJson(file);
  return Array.isArray(j?.results) ? j.results.length : 0;
}

function getEslintSecurityTotal(file) {
  const j = readJson(file);
  if (!Array.isArray(j)) return 0;
  return j.reduce((sum, f) => {
    const msgs = Array.isArray(f.messages) ? f.messages : [];
    return sum + msgs.filter((m) => String(m.ruleId || '').startsWith('security/')).length;
  }, 0);
}

function printTable() {
  const rows = [
    [
      'Backend npm audit',
      getAuditTotal('backend/audit-backend-baseline.json'),
      getAuditTotal('backend/audit-backend-postfix.json'),
    ],
    [
      'Frontend npm audit',
      getAuditTotal('frontend/audit-frontend-baseline.json'),
      getAuditTotal('frontend/audit-frontend-postfix.json'),
    ],
    [
      'Backend SAST (Semgrep)',
      getSastTotal('backend/sast-backend-baseline.json'),
      getSastTotal('backend/sast-backend-postfix.json'),
    ],
    [
      'Frontend SAST (Semgrep)',
      getSastTotal('frontend/sast-frontend-baseline.json'),
      getSastTotal('frontend/sast-frontend-postfix.json'),
    ],
    [
      'Backend ESLint security/*',
      getEslintSecurityTotal('backend/eslint-backend-baseline.json'),
      getEslintSecurityTotal('backend/eslint-backend-postfix.json'),
    ],
    [
      'Frontend ESLint security/*',
      getEslintSecurityTotal('frontend/eslint-frontend-baseline.json'),
      getEslintSecurityTotal('frontend/eslint-frontend-postfix.json'),
    ],
  ];

  console.log('| Метрика | Baseline | Postfix | Delta |');
  console.log('|---|---:|---:|---:|');
  for (const [name, b, p] of rows) {
    const d = p - b;
    const delta = d > 0 ? `+${d}` : `${d}`;
    console.log(`| ${name} | ${b} | ${p} | ${delta} |`);
  }
}

try {
  printTable();
} catch (err) {
  console.error('[security-diff] failed:', err.message);
  process.exit(1);
}
