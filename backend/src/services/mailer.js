'use strict';

const nodemailer = require('nodemailer');

let transporter;

function validateRecipientEmail(raw) {
  const value = String(raw || '').trim();
  // Block SMTP header injection via CRLF and enforce a minimal email shape.
  if (/[\r\n]/.test(value)) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return null;
  return value;
}

function getMailer() {
  if (transporter) return transporter;

  const host = process.env.MAIL_HOST || 'smtp.gmail.com';
  const port = parseInt(process.env.MAIL_PORT || '587', 10);
  const user = process.env.MAIL_USER || process.env.GMAIL_EMAIL;
  const pass = process.env.MAIL_PASS || process.env.GMAIL_APP_PASSWORD;

  if (!user || !pass) {
    throw new Error(
      'SMTP credentials are missing. Configure MAIL_USER/MAIL_PASS or GMAIL_EMAIL/GMAIL_APP_PASSWORD',
    );
  }

  // UNSAFE (before):
  // transporter = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
  // FIXED: enforce TLS parameters and disable local file/url access in templates.
  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    requireTLS: true,
    tls: {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: process.env.NODE_ENV === 'production',
    },
    disableFileAccess: true,
    disableUrlAccess: true,
  });

  return transporter;
}

async function sendVerificationCode({ to, code, expiresMinutes }) {
  const mailer = getMailer();
  const safeRecipient = validateRecipientEmail(to);
  if (!safeRecipient) {
    throw new Error('Invalid recipient email');
  }

  await mailer.sendMail({
    from: process.env.MAIL_FROM || process.env.MAIL_USER || process.env.GMAIL_EMAIL,
    to: safeRecipient,
    subject: 'MedIS verification code',
    text: `Your verification code is ${code}. It expires in ${expiresMinutes} minutes.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;">
        <h2 style="margin:0 0 12px;">MedIS Verification</h2>
        <p style="margin:0 0 12px;">Use this one-time code to continue sign in:</p>
        <div style="font-size:32px;letter-spacing:6px;font-weight:700;background:#eff6ff;padding:14px 18px;border-radius:10px;display:inline-block;">
          ${code}
        </div>
        <p style="margin:14px 0 0;color:#64748b;">Code expires in ${expiresMinutes} minutes.</p>
      </div>
    `,
  });
}

module.exports = { sendVerificationCode };
