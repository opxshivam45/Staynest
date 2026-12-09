const router = require('express').Router()
const { register, verifyEmail, resendOtp, login, getMe, updateMe } = require('../controllers/auth.controller')
const { protect } = require('../middleware/auth.middleware')
const { validateRegister, validateLogin } = require('../middleware/validate.middleware')

router.post('/register',     validateRegister, register)
router.post('/verify-email', verifyEmail)
router.post('/resend-otp',   resendOtp)
router.post('/login',        validateLogin,    login)
router.get ('/me',           protect,          getMe)
router.put ('/me',           protect,          updateMe)

module.exports = router