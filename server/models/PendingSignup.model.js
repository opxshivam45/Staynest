const mongoose = require('mongoose')

// Temporary record that lives until the user verifies their email.
// A real User is only created after the correct code is entered.
const pendingSignupSchema = new mongoose.Schema({
  name:         { type: String, required: true, trim: true },
  email:        { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  otpHash:      { type: String, required: true },
  otpExpiresAt: { type: Date,   required: true },
  attempts:     { type: Number, default: 0 },
  lastSentAt:   { type: Date,   default: Date.now },
  // MongoDB deletes the document automatically 1 hour after createdAt
  createdAt:    { type: Date,   default: Date.now, expires: 3600 },
})

module.exports = mongoose.model('PendingSignup', pendingSignupSchema)