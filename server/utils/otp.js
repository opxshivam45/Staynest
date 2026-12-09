const crypto = require('crypto')

// Random 6-digit code, e.g. "048213"
function generateOtp() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0')
}

// Only the hash of the code is stored in the database, never the code itself
function hashOtp(email, otp) {
  return crypto
    .createHmac('sha256', process.env.JWT_SECRET || 'staynest')
    .update(`${email}:${otp}`)
    .digest('hex')
}

function otpMatches(email, otp, storedHash) {
  const a = Buffer.from(hashOtp(email, otp), 'hex')
  const b = Buffer.from(storedHash, 'hex')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

module.exports = { generateOtp, hashOtp, otpMatches }