import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { cleanPhone, emailError, friendlyAuthError, passwordError, phoneError } from '../lib/validation'
import { Alert, AuthCard, Field, Spinner } from '../components/ui'

export default function Register() {
  const navigate = useNavigate()
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [errors, setErrors] = useState<Record<string, string | null>>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [checkEmail, setCheckEmail] = useState(false)

  const validate = () => {
    const e: Record<string, string | null> = {
      phone: phoneError(phone),
      email: emailError(email),
      password: passwordError(password),
      confirm: confirm !== password ? 'Passwords do not match.' : null,
      accepted: accepted ? null : 'You must accept the Terms and Risk Disclaimer.',
    }
    setErrors(e)
    return Object.values(e).every((v) => !v)
  }

  const onSubmit = async (ev: FormEvent) => {
    ev.preventDefault()
    setServerError(null)
    if (!validate()) return
    setBusy(true)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: { phone: cleanPhone(phone), accepted_terms: true },
        emailRedirectTo: `${window.location.origin}/dashboard`,
      },
    })
    setBusy(false)
    if (error) return setServerError(friendlyAuthError(error.message))
    // Supabase hides "email already used" when email confirmation is on: it returns a user with no identities.
    if (data.user && data.user.identities?.length === 0) {
      return setServerError('An account with this email already exists. Try logging in.')
    }
    if (data.session) navigate('/dashboard')
    else setCheckEmail(true)
  }

  if (checkEmail) {
    return (
      <AuthCard title="Check your email" subtitle="One more step to activate your account.">
        <Alert kind="success">
          We sent a confirmation link to <strong>{email}</strong>. Click it to activate your account, then log in.
          Can't find it? Check your spam folder.
        </Alert>
        <Link to="/login" className="btn-gold mt-6 w-full">Go to login</Link>
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title="Create your account"
      subtitle={<>Already have one? <Link to="/login" className="link">Log in</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {serverError && <Alert>{serverError}</Alert>}
        <Field label="Phone number" name="phone" type="tel" autoComplete="tel" placeholder="+234 803 123 4567"
          value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone}
          hint="Include your country code, e.g. +234" />
        <Field label="Email" name="email" type="email" autoComplete="email" placeholder="you@example.com"
          value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <Field label="Password" name="password" type="password" autoComplete="new-password"
          value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password}
          hint="At least 8 characters, with letters and numbers." />
        <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password"
          value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} />

        <div>
          <label className="flex items-start gap-3 text-sm text-zinc-300">
            <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-gold-400" />
            <span>
              I accept the <Link to="/terms" target="_blank" className="link">Terms</Link> and the{' '}
              <Link to="/risk-disclaimer" target="_blank" className="link">Risk Disclaimer</Link>, and I have read the{' '}
              <Link to="/privacy" target="_blank" className="link">Privacy Policy</Link>.
            </span>
          </label>
          {errors.accepted && <p className="mt-1.5 text-xs text-red-300">{errors.accepted}</p>}
        </div>

        <button type="submit" className="btn-gold w-full" disabled={busy}>
          {busy && <Spinner className="h-4 w-4" />} Create account
        </button>
      </form>
    </AuthCard>
  )
}
