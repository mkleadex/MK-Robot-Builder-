import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { formatMoney } from '../lib/settings'
import { startPayment } from '../lib/payments'
import type { PublicSettings } from '../lib/types'
import { Alert, Spinner } from './ui'

/**
 * How users buy credits.
 * - Online payment (packages) appears only when the admin switched it ON.
 * - The admin's WhatsApp / phone contact is always shown.
 * Set both in Admin -> Payments.
 */
export default function BuyCredits({ settings, preview = false }: { settings: PublicSettings; preview?: boolean }) {
  const { session } = useAuth()
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const wa = settings.contact_whatsapp.replace(/\D/g, '')
  const phone = settings.contact_phone.trim()
  const waText = encodeURIComponent('Hello, I would like to buy credits for MK Robot Builder.')
  const packages = (settings.credit_packages ?? []).filter((p) => p.credits > 0 && p.price > 0)
  const online = settings.payments_enabled && settings.payment_provider !== 'none' && packages.length > 0

  const pay = async (index: number) => {
    if (preview) return
    setError(null)
    setBusy(index)
    const { url, error } = await startPayment(index)
    if (url) {
      window.location.href = url // go to the Paystack / Flutterwave checkout
      return
    }
    setBusy(null)
    setError(error ?? 'Could not start the payment.')
  }

  return (
    <div className="card border-gold-400/30 p-6">
      <h3 className="text-lg font-semibold">Buy credits</h3>

      {online && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-zinc-400">
            Pay online with <span className="font-medium capitalize text-zinc-200">{settings.payment_provider}</span>. Credits are added automatically.
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            {settings.credit_packages.map((p, i) =>
              p.credits > 0 && p.price > 0 ? (
                session || preview ? (
                  <button key={i} onClick={() => pay(i)} disabled={busy !== null}
                    className="rounded-xl border border-ink-600 bg-ink-850 px-4 py-3 text-left transition hover:border-gold-400/60 disabled:opacity-60">
                    <span className="block font-display text-xl font-bold text-gold-400">{p.credits} credits</span>
                    <span className="flex items-center gap-2 text-sm text-zinc-300">
                      {busy === i && <Spinner className="h-3.5 w-3.5" />} {formatMoney(p.price, settings.currency)}
                    </span>
                  </button>
                ) : (
                  <Link key={i} to="/register" className="rounded-xl border border-ink-600 bg-ink-850 px-4 py-3 transition hover:border-gold-400/60">
                    <span className="block font-display text-xl font-bold text-gold-400">{p.credits} credits</span>
                    <span className="text-sm text-zinc-300">{formatMoney(p.price, settings.currency)}</span>
                  </Link>
                )
              ) : null,
            )}
          </div>
          {error && <Alert>{error}</Alert>}
          <p className="text-xs text-zinc-500">Or contact the admin:</p>
        </div>
      )}

      <p className="mt-3 text-sm text-zinc-300">{settings.contact_message || 'Contact admin to buy credits.'}</p>
      {wa || phone ? (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {wa && (
            <a href={`https://wa.me/${wa}?text=${waText}`} target="_blank" rel="noopener noreferrer" className={online ? 'btn-ghost' : 'btn-gold'}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
                <path d="M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2.1 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.3z" />
              </svg>
              WhatsApp admin
            </a>
          )}
          {phone && (
            <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="btn-ghost">
              Call {phone}
            </a>
          )}
        </div>
      ) : (
        <p className="mt-3 text-xs text-zinc-500">The admin hasn't added contact details yet.</p>
      )}
    </div>
  )
}
