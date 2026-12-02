import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import type { AppSettings, Payment } from '../../lib/types'
import { formatDate } from '../../lib/download'
import BuyCredits from '../../components/BuyCredits'
import { Alert, Field, FullPageSpinner, Spinner } from '../../components/ui'
import { useAppSettings } from './useAppSettings'

interface PaymentRow extends Payment {
  user: { email: string | null } | null
}

export default function Payments() {
  const { settings, error, save } = useAppSettings()
  const [enabled, setEnabled] = useState(false)
  const [provider, setProvider] = useState<AppSettings['payment_provider']>('none')
  const [whatsapp, setWhatsapp] = useState('')
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  const [currency, setCurrency] = useState('NGN')
  const [packages, setPackages] = useState<{ credits: string; price: string }[]>([])
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  const [payments, setPayments] = useState<PaymentRow[] | null>(null)

  useEffect(() => {
    if (!settings) return
    setEnabled(settings.payments_enabled)
    setProvider(settings.payment_provider)
    setWhatsapp(settings.contact_whatsapp)
    setPhone(settings.contact_phone)
    setMessage(settings.contact_message)
    setCurrency(settings.currency)
    setPackages((settings.credit_packages ?? []).map((p) => ({ credits: String(p.credits), price: String(p.price) })))
  }, [settings])

  useEffect(() => {
    supabase
      .from('payments')
      .select('*, user:profiles!payments_user_id_fkey(email)')
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => setPayments((data as unknown as PaymentRow[]) ?? []))
  }, [])

  if (error) return <Alert>{error}</Alert>
  if (!settings) return <FullPageSpinner />

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setMsg(null)
    if (enabled && provider === 'none') return setMsg({ kind: 'error', text: 'Choose Paystack or Flutterwave before switching online payments on.' })
    const pkgs = packages.map((p) => ({ credits: Number(p.credits), price: Number(p.price) }))
    if (pkgs.some((p) => !Number.isInteger(p.credits) || p.credits <= 0 || !(p.price > 0))) {
      return setMsg({ kind: 'error', text: 'Each package needs whole-number credits above 0 and a price above 0.' })
    }
    if (enabled && pkgs.length === 0) return setMsg({ kind: 'error', text: 'Add at least one credit package before switching online payments on.' })
    if (whatsapp && !/^\+?[\d\s-]{7,20}$/.test(whatsapp)) return setMsg({ kind: 'error', text: 'WhatsApp number: digits only, with country code, e.g. +2348012345678.' })
    if (phone && !/^\+?[\d\s()-]{7,20}$/.test(phone)) return setMsg({ kind: 'error', text: 'Phone: digits only, e.g. +234 801 234 5678.' })
    setSaving(true)
    const err = await save({
      payments_enabled: enabled,
      payment_provider: provider,
      contact_whatsapp: whatsapp.trim(),
      contact_phone: phone.trim(),
      contact_message: message.trim() || 'Contact admin to buy credits.',
      currency,
      credit_packages: pkgs,
    })
    setSaving(false)
    setMsg(err ? { kind: 'error', text: err } : { kind: 'success', text: 'Saved.' })
  }

  const preview = {
    ...settings,
    payments_enabled: enabled,
    payment_provider: provider,
    contact_whatsapp: whatsapp,
    contact_phone: phone,
    contact_message: message,
    currency,
    credit_packages: packages.map((p) => ({ credits: Number(p.credits) || 0, price: Number(p.price) || 0 })),
  }
  const setPkg = (i: number, k: 'credits' | 'price', v: string) => setPackages((list) => list.map((p, j) => (j === i ? { ...p, [k]: v } : p)))

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold">Payments</h2>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <form onSubmit={onSubmit} className="space-y-6">
          <section className="card space-y-4 p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-semibold">Online payment gateway</h3>
                <p className="mt-1 text-sm text-zinc-400">
                  When ON, users can pay online and get credits automatically. When OFF, they see your contact details below and you add credits by hand (Users → Add credits).
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                aria-label="Online payments"
                onClick={() => setEnabled((v) => !v)}
                className={`relative h-7 w-12 shrink-0 rounded-full transition ${enabled ? 'bg-gold-400' : 'bg-ink-600'}`}
              >
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${enabled ? 'left-6' : 'left-1'}`} />
              </button>
            </div>
            <div className="max-w-xs space-y-1.5">
              <label htmlFor="provider" className="block text-sm font-medium text-zinc-200">Provider</label>
              <select id="provider" className="input" value={provider} onChange={(e) => setProvider(e.target.value as AppSettings['payment_provider'])}>
                <option value="none">None</option>
                <option value="paystack">Paystack</option>
                <option value="flutterwave">Flutterwave</option>
              </select>
            </div>
            <Alert kind="info">
              Before switching ON: save your provider's secret key as a Supabase secret, deploy the payment functions, set the webhook URL
              in the provider's dashboard, and test with their <strong>test keys</strong> first. The README "Going live: online payments"
              section has every step. Until then keep this <strong>OFF</strong>: manual funding by the admin keeps working.
            </Alert>
          </section>

          <section className="card space-y-4 p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="font-semibold">Credit packages (online payment)</h3>
                <p className="mt-1 text-sm text-zinc-400">What users can buy online. Prices are always taken from here on the server.</p>
              </div>
              <div className="w-32 space-y-1.5">
                <label htmlFor="currency" className="block text-xs font-medium text-zinc-400">Currency</label>
                <select id="currency" className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  {['NGN', 'USD', 'GHS', 'KES', 'ZAR'].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-2">
              {packages.map((p, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input className="input" type="number" min={1} step={1} placeholder="Credits" value={p.credits}
                    onChange={(e) => setPkg(i, 'credits', e.target.value)} aria-label={`Package ${i + 1} credits`} />
                  <span className="text-sm text-zinc-500">credits for</span>
                  <input className="input" type="number" min={1} step="0.01" placeholder="Price" value={p.price}
                    onChange={(e) => setPkg(i, 'price', e.target.value)} aria-label={`Package ${i + 1} price`} />
                  <span className="text-sm text-zinc-500">{currency}</span>
                  <button type="button" onClick={() => setPackages((l) => l.filter((_, j) => j !== i))}
                    className="rounded-lg px-2 py-1 text-zinc-500 hover:text-red-300" aria-label={`Remove package ${i + 1}`}>✕</button>
                </div>
              ))}
              {packages.length < 6 && (
                <button type="button" onClick={() => setPackages((l) => [...l, { credits: '', price: '' }])} className="btn-ghost px-3 py-1.5 text-xs">
                  + Add package
                </button>
              )}
            </div>
          </section>

          <section className="card space-y-4 p-5">
            <h3 className="font-semibold">"Contact admin to buy credits"</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="WhatsApp number" name="whatsapp" placeholder="+2348012345678" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} maxLength={30}
                hint="With country code. Opens a WhatsApp chat with you." />
              <Field label="Phone number" name="contact_phone" placeholder="+234 801 234 5678" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} />
            </div>
            <Field label="Message shown to users" name="contact_message" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={300}
              placeholder="e.g. 100 credits = ₦5,000. Send payment proof on WhatsApp." />
          </section>

          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
          <button className="btn-gold" disabled={saving}>{saving && <Spinner className="h-4 w-4" />} Save payment settings</button>
        </form>

        <aside className="space-y-2">
          <p className="text-xs uppercase tracking-wider text-zinc-500">Preview: what users see</p>
          <BuyCredits settings={preview} preview />
        </aside>
      </div>

      <section>
        <h3 className="mb-3 text-lg font-semibold">Online payments</h3>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-ink-700 text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Provider</th>
                <th className="px-4 py-3 text-right font-medium">Amount</th>
                <th className="px-4 py-3 text-right font-medium">Credits</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              {payments === null ? (
                <tr><td colSpan={6} className="p-6 text-center text-gold-400"><Spinner className="mx-auto h-5 w-5" /></td></tr>
              ) : payments.length === 0 ? (
                <tr><td colSpan={6} className="p-6 text-center text-zinc-500">No online payments yet.</td></tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-zinc-400">{formatDate(p.created_at)}</td>
                    <td className="px-4 py-2.5 text-zinc-200">{p.user?.email}</td>
                    <td className="px-4 py-2.5 capitalize text-zinc-400">{p.provider}</td>
                    <td className="px-4 py-2.5 text-right text-zinc-200">{p.currency} {Number(p.amount).toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-right text-gold-400">{p.credits}</td>
                    <td className="px-4 py-2.5 text-xs">{p.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
