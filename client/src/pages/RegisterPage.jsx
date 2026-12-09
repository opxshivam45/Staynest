import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '../services/api'
import { useAuth } from '../context/AuthContext'

export default function RegisterPage() {
  const [step, setStep] = useState('form') // 'form' → 'verify'
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' })
  const [otp, setOtp] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const { login } = useAuth()
  const navigate = useNavigate()

  const handleChange = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }))

  // Countdown for the "Resend code" button
  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown(c => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  // Step 1: send the verification code
  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (form.password !== form.confirm) {
      return setError('Passwords do not match')
    }
    setLoading(true)
    try {
      await api.post('/auth/register', { name: form.name, email: form.email, password: form.password })
      setStep('verify')
      setCooldown(60)
      setInfo(`We sent a 6-digit code to ${form.email.trim()}`)
    } catch (err) {
      const wait = err.response?.data?.retryAfter
      if (err.response?.status === 429 && wait) {
        // A code was already sent a moment ago — go to the code screen
        setStep('verify')
        setCooldown(wait)
        setInfo(`A code was already sent to ${form.email.trim()}`)
      } else {
        setError(err.response?.data?.message || 'Registration failed. Please try again.')
      }
    } finally {
      setLoading(false)
    }
  }

  // Step 2: check the code, then log the user in
  const handleVerify = async (e) => {
    e.preventDefault()
    setError('')
    setInfo('')
    if (otp.length !== 6) return setError('Please enter the 6-digit code')
    setLoading(true)
    try {
      await api.post('/auth/verify-email', { email: form.email, otp })
      await login(form.email, form.password)
      navigate('/')
    } catch (err) {
      setError(err.response?.data?.message || 'Verification failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (cooldown > 0) return
    setError('')
    setInfo('')
    try {
      await api.post('/auth/resend-otp', { email: form.email })
      setCooldown(60)
      setOtp('')
      setInfo('A new code has been sent to your email')
    } catch (err) {
      const wait = err.response?.data?.retryAfter
      if (wait) setCooldown(wait)
      setError(err.response?.data?.message || 'Could not resend the code. Please try again.')
    }
  }

  const backToForm = () => {
    setStep('form')
    setOtp('')
    setError('')
    setInfo('')
  }

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-12 h-12 bg-brand-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <span className="text-white text-xl">{step === 'form' ? '🏡' : '✉️'}</span>
          </div>
          <h1 className="font-display text-3xl font-bold text-gray-900 dark:text-white mb-2">
            {step === 'form' ? 'Create account' : 'Verify your email'}
          </h1>
          <p className="text-gray-500 dark:text-slate-400">
            {step === 'form' ? 'Join thousands of happy travellers' : 'Enter the code we sent you'}
          </p>
        </div>
        <div className="card p-8 shadow-xl">
          {error && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 rounded-xl px-4 py-3 text-sm mb-5">
              {error}
            </div>
          )}
          {info && !error && (
            <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-400 rounded-xl px-4 py-3 text-sm mb-5">
              {info}
            </div>
          )}

          {step === 'form' ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1.5">Full name</label>
                <input type="text" name="name" value={form.name} onChange={handleChange}
                  placeholder="Aniket Sharma" required className="input-field" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1.5">Email address</label>
                <input type="email" name="email" value={form.email} onChange={handleChange}
                  placeholder="you@example.com" required className="input-field" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1.5">Password</label>
                <input type="password" name="password" value={form.password} onChange={handleChange}
                  placeholder="At least 6 characters" required className="input-field" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1.5">Confirm password</label>
                <input type="password" name="confirm" value={form.confirm} onChange={handleChange}
                  placeholder="••••••••" required className="input-field" />
              </div>
              <button type="submit" disabled={loading}
                className="btn-primary w-full py-3.5 text-base mt-2 disabled:opacity-60 disabled:cursor-not-allowed">
                {loading ? 'Sending code…' : 'Create Account'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerify} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1.5">
                  6-digit verification code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otp}
                  onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  required
                  autoFocus
                  className="input-field text-center text-2xl tracking-[0.5em] font-semibold"
                />
              </div>
              <button type="submit" disabled={loading || otp.length !== 6}
                className="btn-primary w-full py-3.5 text-base mt-2 disabled:opacity-60 disabled:cursor-not-allowed">
                {loading ? 'Verifying…' : 'Verify & Create Account'}
              </button>
              <div className="flex items-center justify-between text-sm pt-1">
                <button type="button" onClick={backToForm}
                  className="text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200 transition-colors">
                  ← Change email
                </button>
                <button type="button" onClick={handleResend} disabled={cooldown > 0}
                  className="text-brand-500 hover:text-brand-600 font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                  {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
                </button>
              </div>
            </form>
          )}

          <p className="text-center text-sm text-gray-500 dark:text-slate-400 mt-5">
            Already have an account?{' '}
            <Link to="/login" className="text-brand-500 hover:text-brand-600 font-medium transition-colors">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}