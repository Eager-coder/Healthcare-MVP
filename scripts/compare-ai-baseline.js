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
      getAuditTotal('assignment-3/backend/audit-backend-baseline.json'),
      getAuditTotal('healthcare-mvp-ai-version/backend/audit-backend-baseline.json'),
    ],
    [
      'Frontend npm audit',
      getAuditTotal('assignment-3/frontend/audit-frontend-baseline.json'),
      getAuditTotal('healthcare-mvp-ai-version/frontend/audit-frontend-baseline.json'),
    ],
    [
      'Backend SAST (Semgrep)',
      getSastTotal('assignment-3/backend/sast-backend-baseline.json'),
      getSastTotal('healthcare-mvp-ai-version/backend/sast-backend-baseline.json'),
    ],
    [
      'Frontend SAST (Semgrep)',
      getSastTotal('assignment-3/frontend/sast-frontend-baseline.json'),
      getSastTotal('healthcare-mvp-ai-version/frontend/sast-frontend-baseline.json'),
    ],
    [
      'Backend ESLint security/*',
      getEslintSecurityTotal('assignment-3/backend/eslint-backend-baseline.json'),
      getEslintSecurityTotal('healthcare-mvp-ai-version/backend/eslint-backend-baseline.json'),
    ],
    [
      'Frontend ESLint security/*',
      getEslintSecurityTotal('assignment-3/frontend/eslint-frontend-baseline.json'),
      getEslintSecurityTotal('healthcare-mvp-ai-version/frontend/eslint-frontend-baseline.json'),
    ],
  ];

  console.log('| Metric | Assignment-3 Baseline | AI Baseline | Delta (AI - A3) |');
  console.log('|---|---:|---:|---:|');
  for (const [name, a3, ai] of rows) {
    const d = ai - a3;
    const delta = d > 0 ? `+${d}` : `${d}`;
    console.log(`| ${name} | ${a3} | ${ai} | ${delta} |`);
  }
}

try {
  printTable();
} catch (err) {
  console.error('[compare-ai-baseline] failed:', err.message);
  process.exit(1);
}
