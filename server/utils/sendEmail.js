const nodemailer = require('nodemailer')

let transporter = null

function getTransporter() {
  if (transporter) return transporter
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env
  if (!SMTP_USER || !SMTP_PASS) return null

  const port = Number(SMTP_PORT) || 465
  transporter = nodemailer.createTransport({
    host:   SMTP_HOST || 'smtp.gmail.com',
    port,
    secure: port === 465,
    // Gmail shows app passwords with spaces; remove them
    auth:   { user: SMTP_USER, pass: SMTP_PASS.replace(/\s/g, '') },
  })
  return transporter
}

const escapeHtml = (s = '') =>
  String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

async function sendOtpEmail(to, name, otp) {
  const t = getTransporter()

  if (!t) {
    // Development fallback so you can still test without email set up
    if (process.env.NODE_ENV === 'production') throw new Error('Email (SMTP) is not configured')
    console.log(`⚠️  SMTP not configured. Verification code for ${to}: ${otp}`)
    return
  }

  const from = process.env.EMAIL_FROM || `"StayNest" <${process.env.SMTP_USER}>`

  await t.sendMail({
    from,
    to,
    subject: `${otp} is your StayNest verification code`,
    text: `Hi ${name},\n\nYour StayNest verification code is ${otp}.\nIt expires in 10 minutes.\n\nIf you didn't sign up, you can ignore this email.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #eee;border-radius:12px">
        <h2 style="color:#ff385c;margin:0 0 12px">StayNest 🏡</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>Use this code to verify your email and finish creating your account:</p>
        <p style="font-size:32px;letter-spacing:8px;font-weight:bold;margin:20px 0">${otp}</p>
        <p style="color:#666">This code expires in 10 minutes.<br>If you didn't sign up, you can ignore this email.</p>
      </div>`,
  })
}

module.exports = { sendOtpEmail }