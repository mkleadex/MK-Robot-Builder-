import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { adminUpdateEmail, friendlyDbError } from '../../lib/admin'
import type { CreditTransaction, Profile, Robot } from '../../lib/types'
import { formatDate } from '../../lib/download'
import { emailError, phoneError, cleanPhone } from '../../lib/validation'
import { Alert, Field, FullPageSpinner, Spinner } from '../../components/ui'
import StatusBadge from '../dashboard/StatusBadge'

export default function UserDetail() {
  const { id } = useParams<{ id: string }>()
  const { profile: me, refreshProfile } = useAuth()
  const [user, setUser] = useState<Profile | null | undefined>(undefined)
  const [robots, setRobots] = useState<Robot[]>([])
  const [ledger, setLedger] = useState<CreditTransaction[]>([])

  // Edit form
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [status, setStatus] = useState<'active' | 'blocked'>('active')
  const [saving, setSaving] = useState(false)
  const [editMsg, setEditMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)

  // Credits form
  const [direction, setDirection] = useState<'add' | 'deduct'>('add')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [adjusting, setAdjusting] = useState(false)
  const [creditMsg, setCreditMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)

  const load = useCallback(async () => {
    if (!id) return
    const [p, r, l] = await Promise.all([
      supabase.from('profiles').select('id, email, phone, role, status, credits, created_at').eq('id', id).maybeSingle(),
      supabase.from('robots').select('id, user_id, title, status, file_name, created_at, updated_at').eq('user_id', id).order('created_at', { ascending: false }),
      supabase.from('credit_transactions').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(20),
    ])
    const prof = (p.data as Profile | null) ?? null
    setUser(prof)
    if (prof) {
      setEmail(prof.email ?? '')
      setPhone(prof.phone ?? '')
      setStatus(prof.status)
    }
    setRobots((r.data as Robot[]) ?? [])
    setLedger((l.data as CreditTransaction[]) ?? [])
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  if (user === undefined) return <FullPageSpinner />
  if (user === null) return <Alert>User not found.</Alert>

  const isMe = me?.id === user.id

  const onSave = async (e: FormEvent) => {
    e.preventDefault()
    setEditMsg(null)
    const err = emailError(email) ?? (phone.trim() ? phoneError(phone) : null)
    if (err) return setEditMsg({ kind: 'error', text: err })
    setSaving(true)
    // 1. Login email (needs the admin-users Edge Function)
    if (email.trim().toLowerCase() !== (user.email ?? '').toLowerCase()) {
      const msg = await adminUpdateEmail(user.id, email.trim())
      if (msg) {
        setSaving(false)
        return setEditMsg({ kind: 'error', text: msg })
      }
    }
    // 2. Phone + status (direct, protected by database rules)
    const { error } = await supabase
      .from('profiles')
      .update({ phone: phone.trim() ? cleanPhone(phone) : null, status })
      .eq('id', user.id)
    setSaving(false)
    if (error) return setEditMsg({ kind: 'error', text: friendlyDbError(error.message) })
    setEditMsg({ kind: 'success', text: 'Saved.' })
    load()
  }

  const onAdjust = async (e: FormEvent) => {
    e.preventDefault()
    setCreditMsg(null)
    const n = Math.floor(Number(amount))
    if (!Number.isFinite(n) || n <= 0) return setCreditMsg({ kind: 'error', text: 'Enter a whole number greater than 0.' })
    if (reason.trim().length < 3) return setCreditMsg({ kind: 'error', text: 'Please write a reason. It is saved in the ledger.' })
    const signed = direction === 'add' ? n : -n
    if (!window.confirm(`${direction === 'add' ? 'Add' : 'Deduct'} ${n} credits ${direction === 'add' ? 'to' : 'from'} ${user.email}?`)) return
    setAdjusting(true)
    const { data, error } = await supabase.rpc('admin_adjust_credits', { p_user_id: user.id, p_amount: signed, p_reason: reason.trim() })
    setAdjusting(false)
    if (error) return setCreditMsg({ kind: 'error', text: friendlyDbError(error.message) })
    setCreditMsg({ kind: 'success', text: `Done. New balance: ${data} credits.` })
    setAmount('')
    setReason('')
    load()
    if (isMe) refreshProfile()
  }

  return (
    <div className="space-y-6">
      <Link to="/admin/users" className="text-sm text-zinc-400 hover:text-gold-300">← All users</Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold">{user.email}</h2>
          <p className="mt-1 text-sm text-zinc-400">
            {user.role === 'admin' ? 'Admin · ' : ''}Joined {formatDate(user.created_at)} · {robots.length} robot{robots.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="card px-5 py-3 text-right">
          <p className="text-xs text-zinc-400">Credit balance</p>
          <p className="font-display text-3xl font-bold text-gold-400">{user.credits}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Edit */}
        <form onSubmit={onSave} className="card space-y-4 p-5">
          <h3 className="font-semibold">Edit details</h3>
          {editMsg && <Alert kind={editMsg.kind}>{editMsg.text}</Alert>}
          <Field label="Email (login)" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
            hint="Changing it changes the email they log in with. It is confirmed immediately." />
          <Field label="Phone" name="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <div className="space-y-1.5">
            <label htmlFor="status" className="block text-sm font-medium text-zinc-200">Status</label>
            <select id="status" className="input" value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'blocked')} disabled={isMe}>
              <option value="active">Active</option>
              <option value="blocked">Blocked (cannot use the AI)</option>
            </select>
            {isMe && <p className="text-xs text-zinc-500">You can't block your own account.</p>}
          </div>
          <button className="btn-gold" disabled={saving}>{saving && <Spinner className="h-4 w-4" />} Save changes</button>
        </form>

        {/* Credits */}
        <form onSubmit={onAdjust} className="card space-y-4 p-5">
          <h3 className="font-semibold">Add or deduct credits</h3>
          {creditMsg && <Alert kind={creditMsg.kind}>{creditMsg.text}</Alert>}
          <div className="flex gap-2">
            {(['add', 'deduct'] as const).map((d) => (
              <button key={d} type="button" onClick={() => setDirection(d)}
                className={`flex-1 rounded-xl border px-4 py-2 text-sm font-medium transition ${direction === d ? (d === 'add' ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-300' : 'border-red-500/60 bg-red-500/10 text-red-300') : 'border-ink-600 text-zinc-400'}`}>
                {d === 'add' ? '+ Add' : '− Deduct'}
              </button>
            ))}
          </div>
          <Field label="Amount (credits)" name="amount" type="number" min={1} step={1} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <Field label="Reason (saved in the ledger)" name="reason" placeholder="e.g. Paid ₦5,000 by bank transfer, ref 1234" value={reason}
            onChange={(e) => setReason(e.target.value)} maxLength={500} />
          <button className={direction === 'add' ? 'btn-gold' : 'btn-ghost border-red-500/50 text-red-300'} disabled={adjusting}>
            {adjusting && <Spinner className="h-4 w-4" />} {direction === 'add' ? 'Add credits' : 'Deduct credits'}
          </button>
        </form>
      </div>

      {/* Robots */}
      <section>
        <h3 className="mb-3 text-lg font-semibold">Robots</h3>
        {robots.length === 0 ? (
          <div className="card p-6 text-sm text-zinc-500">This user has no robots yet.</div>
        ) : (
          <ul className="card divide-y divide-ink-700">
            {robots.map((r) => (
              <li key={r.id}>
                <Link to={`/admin/robots/${r.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-ink-850">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-100">{r.title}</p>
                    <p className="text-xs text-zinc-500">{formatDate(r.created_at)}{r.file_name ? ` · ${r.file_name}` : ''}</p>
                  </div>
                  <StatusBadge status={r.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Ledger */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold">Recent credit activity</h3>
          <Link to={`/admin/ledger?user=${user.id}`} className="link text-sm">Full history</Link>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <tbody className="divide-y divide-ink-700">
              {ledger.length === 0 && <tr><td className="p-5 text-zinc-500">No transactions yet.</td></tr>}
              {ledger.map((t) => (
                <tr key={t.id}>
                  <td className="whitespace-nowrap px-4 py-2.5 text-zinc-400">{formatDate(t.created_at)}</td>
                  <td className="px-4 py-2.5 text-zinc-200">{t.reason} <span className="text-xs text-zinc-500">({t.actor})</span></td>
                  <td className={`px-4 py-2.5 text-right font-semibold ${t.amount > 0 ? 'text-emerald-300' : 'text-red-300'}`}>{t.amount > 0 ? `+${t.amount}` : t.amount}</td>
                  <td className="px-4 py-2.5 text-right text-zinc-400">{t.balance_after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
