const nodemailer = require('nodemailer');

let transporter;
function getTransporter() {
  if (transporter) return transporter;
  const required = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) throw new Error(`SMTP-Konfiguration fehlt: ${missing.join(', ')}`);
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    tls: { rejectUnauthorized: String(process.env.SMTP_TLS_REJECT_UNAUTHORIZED || 'true').toLowerCase() !== 'false' }
  });
  return transporter;
}

async function sendMail({ to, subject, text, attachments = [] }) {
  if (!to || !String(to).trim()) throw new Error('E-Mail-Empfänger fehlt.');
  const info = await getTransporter().sendMail({
    from: process.env.MAIL_FROM,
    to: String(to).trim(), subject, text, attachments
  });
  console.log(`[MAIL] Gesendet an ${to}; messageId=${info.messageId}`);
  return info.messageId;
}

module.exports = { sendMail };
