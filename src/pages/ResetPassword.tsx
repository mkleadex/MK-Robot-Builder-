import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { friendlyAuthError, passwordError } from '../lib/validation'
import { Alert, AuthCard, Field, FullPageSpinner, Spinner } from '../components/ui'

/** The page the "reset password" email link opens. */
export default function ResetPassword() {
  const navigate = useNavigate()
  const { session, loading } = useAuth()
  const [waited, setWaited] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  // Give Supabase a moment to read the login code from the link.
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 2500)
    return () => clearTimeout(t)
  }, [])

  const onSubmit = async (ev: FormEvent) => {
    ev.preventDefault()
    const err = passwordError(password) ?? (password !== confirm ? 'Passwords do not match.' : null)
    if (err) return setError(err)
    setError(null)
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) return setError(friendlyAuthError(error.message))
    setDone(true)
    setTimeout(() => navigate('/dashboard'), 1500)
  }

  if (!session && (loading || !waited)) return <FullPageSpinner />

  if (!session) {
    return (
      <AuthCard title="Link expired">
        <Alert>This reset link is invalid or has expired. Please request a new one.</Alert>
        <Link to="/forgot-password" className="btn-gold mt-6 w-full">Request new link</Link>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Set a new password">
      {done ? (
        <Alert kind="success">Password updated. Taking you to your dashboard…</Alert>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {error && <Alert>{error}</Alert>}
          <Field label="New password" name="password" type="password" autoComplete="new-password"
            value={password} onChange={(e) => setPassword(e.target.value)}
            hint="At least 8 characters, with letters and numbers." />
          <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password"
            value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <button type="submit" className="btn-gold w-full" disabled={busy}>
            {busy && <Spinner className="h-4 w-4" />} Save new password
          </button>
        </form>
      )}
    </AuthCard>
  )
}
