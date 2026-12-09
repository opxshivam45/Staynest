const jwt           = require('jsonwebtoken')
const bcrypt        = require('bcryptjs')
const User          = require('../models/User.model')
const PendingSignup = require('../models/PendingSignup.model')
const { generateOtp, hashOtp, otpMatches } = require('../utils/otp')
const { sendOtpEmail } = require('../utils/sendEmail')

const OTP_TTL_MS          = 10 * 60 * 1000 // code valid for 10 minutes
const RESEND_COOLDOWN_MS  = 60 * 1000      // 1 minute between emails
const MAX_ATTEMPTS        = 5              // wrong guesses allowed

const normEmail = e => String(e || '').trim().toLowerCase()

function signToken(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  })
}

const userPayload = user => ({
  id: user._id, name: user.name, email: user.email, avatar: user.avatar, isHost: user.isHost,
})

// Returns seconds the user still has to wait, or 0
function cooldownLeft(pending) {
  const left = RESEND_COOLDOWN_MS - (Date.now() - pending.lastSentAt.getTime())
  return left > 0 ? Math.ceil(left / 1000) : 0
}

// POST /api/auth/register  → validates, then emails a 6-digit code
async function register(req, res) {
  const name     = req.body.name.trim()
  const email    = normEmail(req.body.email)
  const password = req.body.password

  if (await User.findOne({ email }))
    return res.status(400).json({ message: 'This email is already registered. Please log in.' })

  const existing = await PendingSignup.findOne({ email })
  if (existing) {
    const wait = cooldownLeft(existing)
    if (wait) return res.status(429).json({ message: `Please wait ${wait}s before requesting another code.`, retryAfter: wait })
  }

  const otp          = generateOtp()
  const passwordHash = await bcrypt.hash(password, 12)

  await PendingSignup.findOneAndUpdate(
    { email },
    {
      name, email, passwordHash,
      otpHash:      hashOtp(email, otp),
      otpExpiresAt: new Date(Date.now() + OTP_TTL_MS),
      attempts:     0,
      lastSentAt:   new Date(),
      createdAt:    new Date(),
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  )

  try {
    await sendOtpEmail(email, name, otp)
  } catch (err) {
    console.error('Email send failed:', err.message)
    await PendingSignup.deleteOne({ email })
    return res.status(500).json({ message: 'Could not send the verification email. Please try again.' })
  }

  res.status(200).json({ message: 'Verification code sent', email })
}

// POST /api/auth/verify-email  → checks the code, then creates the real account
async function verifyEmail(req, res) {
  const email = normEmail(req.body.email)
  const otp   = String(req.body.otp || '').trim()

  if (!/^\d{6}$/.test(otp))
    return res.status(400).json({ message: 'Please enter the 6-digit code' })

  const pending = await PendingSignup.findOne({ email })
  if (!pending)
    return res.status(400).json({ message: 'Signup not found or expired. Please register again.' })

  if (pending.attempts >= MAX_ATTEMPTS) {
    await PendingSignup.deleteOne({ email })
    return res.status(429).json({ message: 'Too many wrong attempts. Please register again.' })
  }

  if (pending.otpExpiresAt < new Date())
    return res.status(400).json({ message: 'This code has expired. Please request a new one.' })

  if (!otpMatches(email, otp, pending.otpHash)) {
    pending.attempts += 1
    await pending.save()
    const left = MAX_ATTEMPTS - pending.attempts
    return res.status(400).json({ message: `Incorrect code. ${left} attempt${left === 1 ? '' : 's'} left.` })
  }

  // Code is correct → create the account (email is unique in the User collection)
  if (await User.findOne({ email })) {
    await PendingSignup.deleteOne({ email })
    return res.status(400).json({ message: 'This email is already registered. Please log in.' })
  }

  const user = new User({ name: pending.name, email, password: pending.passwordHash })
  user.$locals.passwordHashed = true // password is already hashed
  try {
    await user.save()
  } catch (err) {
    if (err.code === 11000)
      return res.status(400).json({ message: 'This email is already registered. Please log in.' })
    throw err
  }

  await PendingSignup.deleteOne({ email })
  res.status(201).json({ message: 'Email verified. Account created!', token: signToken(user._id), user: userPayload(user) })
}

// POST /api/auth/resend-otp  → sends a fresh code
async function resendOtp(req, res) {
  const email   = normEmail(req.body.email)
  const pending = await PendingSignup.findOne({ email })
  if (!pending)
    return res.status(400).json({ message: 'Signup not found or expired. Please register again.' })

  const wait = cooldownLeft(pending)
  if (wait) return res.status(429).json({ message: `Please wait ${wait}s before requesting another code.`, retryAfter: wait })

  const otp = generateOtp()
  pending.otpHash      = hashOtp(email, otp)
  pending.otpExpiresAt = new Date(Date.now() + OTP_TTL_MS)
  pending.attempts     = 0
  pending.lastSentAt   = new Date()
  await pending.save()

  try {
    await sendOtpEmail(email, pending.name, otp)
  } catch (err) {
    console.error('Email send failed:', err.message)
    return res.status(500).json({ message: 'Could not send the verification email. Please try again.' })
  }

  res.json({ message: 'A new code has been sent' })
}

// POST /api/auth/login
async function login(req, res) {
  const email    = normEmail(req.body.email)
  const password = req.body.password
  const user = await User.findOne({ email }).select('+password')
  if (!user || !(await user.comparePassword(password)))
    return res.status(401).json({ message: 'Invalid email or password' })
  res.json({ token: signToken(user._id), user: userPayload(user) })
}

// GET /api/auth/me  (protected)
async function getMe(req, res) {
  const user = await User.findById(req.user.id).select('-__v')
  if (!user) return res.status(404).json({ message: 'User not found' })
  res.json(user)
}

// PUT /api/auth/me  (protected)
async function updateMe(req, res) {
  const allowed = ['name', 'avatar']
  const updates = {}
  allowed.forEach(field => {
    if (req.body[field] !== undefined) updates[field] = req.body[field]
  })
  const user = await User.findByIdAndUpdate(req.user.id, updates, { new: true, runValidators: true })
  res.json({ id: user._id, name: user.name, email: user.email, avatar: user.avatar })
}

module.exports = { register, verifyEmail, resendOtp, login, getMe, updateMe }