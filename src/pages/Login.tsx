import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { emailError, friendlyAuthError } from '../lib/validation'
import { Alert, AuthCard, Field, Spinner } from '../components/ui'

export default function Login() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { session } = useAuth()
  const rawNext = params.get('next') ?? '/dashboard'
  // only allow redirects inside this site
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [needsConfirm, setNeedsConfirm] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (session) navigate(next, { replace: true })
  }, [session, next, navigate])

  const onSubmit = async (ev: FormEvent) => {
    ev.preventDefault()
    setError(null)
    setInfo(null)
    setNeedsConfirm(false)
    const emailErr = emailError(email)
    if (emailErr) return setError(emailErr)
    if (!password) return setError('Enter your password.')
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
    setBusy(false)
    if (error) {
      setError(friendlyAuthError(error.message))
      if (error.message.toLowerCase().includes('not confirmed')) setNeedsConfirm(true)
    }
  }

  const resend = async () => {
    setBusy(true)
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: `${window.location.origin}/dashboard` },
    })
    setBusy(false)
    if (error) setError(friendlyAuthError(error.message))
    else {
      setError(null)
      setNeedsConfirm(false)
      setInfo('Confirmation email sent again. Check your inbox.')
    }
  }

  return (
    <AuthCard title="Welcome back" subtitle={<>New here? <Link to="/register" className="link">Create an account</Link></>}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Alert>{error}</Alert>}
        {info && <Alert kind="success">{info}</Alert>}
        {needsConfirm && (
          <button type="button" onClick={resend} className="btn-ghost w-full" disabled={busy}>
            Resend confirmation email
          </button>
        )}
        <Field label="Email" name="email" type="email" autoComplete="email"
          value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password" name="password" type="password" autoComplete="current-password"
          value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="text-right text-sm">
          <Link to="/forgot-password" className="link">Forgot password?</Link>
        </div>
        <button type="submit" className="btn-gold w-full" disabled={busy}>
          {busy && <Spinner className="h-4 w-4" />} Log in
        </button>
      </form>
    </AuthCard>
  )
}
