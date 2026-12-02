import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { emailError, friendlyAuthError } from '../lib/validation'
import { Alert, AuthCard, Field, Spinner } from '../components/ui'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  const onSubmit = async (ev: FormEvent) => {
    ev.preventDefault()
    const err = emailError(email)
    if (err) return setError(err)
    setError(null)
    setBusy(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setBusy(false)
    // For privacy we show the same message whether or not the email exists.
    if (error && error.message.toLowerCase().includes('rate')) return setError(friendlyAuthError(error.message))
    setSent(true)
  }

  return (
    <AuthCard title="Forgot password" subtitle="We'll email you a link to set a new password.">
      {sent ? (
        <>
          <Alert kind="success">
            If an account exists for <strong>{email}</strong>, a reset link is on its way. Check your inbox and spam folder.
          </Alert>
          <Link to="/login" className="btn-ghost mt-6 w-full">Back to login</Link>
        </>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {error && <Alert>{error}</Alert>}
          <Field label="Email" name="email" type="email" autoComplete="email"
            value={email} onChange={(e) => setEmail(e.target.value)} />
          <button type="submit" className="btn-gold w-full" disabled={busy}>
            {busy && <Spinner className="h-4 w-4" />} Send reset link
          </button>
          <p className="text-center text-sm"><Link to="/login" className="link">Back to login</Link></p>
        </form>
      )}
    </AuthCard>
  )
}
