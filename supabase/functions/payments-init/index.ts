// =====================================================================
// "payments-init": starts an online payment for a credit package.
//   POST { package_index }  (with the user's login token)
//   -> { url }  the Paystack / Flutterwave checkout page
//
// The PRICE comes from the database (app_settings.credit_packages),
// never from the browser. Only works when the admin switched payments ON
// and the provider's secret key is saved as a Supabase secret.
//
// STATUS: ready to test in the provider's TEST mode. Not used while the
// payments switch is OFF.
// =====================================================================

import { admin, CORS, json } from '../_shared/common.ts'

const ERRORS: Record<string, [number, string]> = {
  PAYMENTS_DISABLED: [503, 'Online payment is switched off. Please contact the admin to buy credits.'],
  PACKAGE_NOT_FOUND: [400, 'That credit package does not exist.'],
  PACKAGE_INVALID: [500, 'That credit package is set up wrongly. Please contact the admin.'],
  ACCOUNT_BLOCKED: [403, 'Your account is blocked. Please contact the admin.'],
  PROFILE_NOT_FOUND: [403, 'Please log out and in again.'],
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405)

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: auth } = await admin.auth.getUser(token)
  if (!auth?.user) return json({ error: 'UNAUTHORIZED', message: 'Please log in again.' }, 401)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'BAD_INPUT', message: 'Invalid request.' }, 400)
  }
  const index = Number(body.package_index)
  if (!Number.isInteger(index) || index < 0 || index > 5) return json({ error: 'BAD_INPUT', message: 'Choose a credit package.' }, 400)

  const { data: settings } = await admin.from('app_settings').select('payments_enabled, payment_provider').eq('id', true).single()
  const provider = settings?.payment_provider as string | undefined
  if (!settings?.payments_enabled || (provider !== 'paystack' && provider !== 'flutterwave')) {
    return json({ error: 'PAYMENTS_DISABLED', message: ERRORS.PAYMENTS_DISABLED[1] }, 503)
  }
  const secret = Deno.env.get(provider === 'paystack' ? 'PAYSTACK_SECRET_KEY' : 'FLW_SECRET_KEY')
  if (!secret) return json({ error: 'NOT_CONFIGURED', message: 'Online payment is not set up yet. Please contact the admin.' }, 503)

  // Where the provider sends the user back to after paying
  const site = (Deno.env.get('SITE_URL') ?? req.headers.get('origin') ?? '').replace(/\/+$/, '')
  if (!/^https?:\/\//.test(site)) return json({ error: 'NOT_CONFIGURED', message: 'SITE_URL secret is missing.' }, 500)

  // 1. Create the pending payment (database decides the price)
  const { data: pay, error } = await admin.rpc('create_payment', { p_user_id: auth.user.id, p_package_index: index, p_provider: provider })
  if (error) {
    const code = Object.keys(ERRORS).find((k) => error.message.includes(k))
    if (code) return json({ error: code, message: ERRORS[code][1] }, ERRORS[code][0])
    console.error('create_payment failed', error.message)
    return json({ error: 'SERVER_ERROR', message: 'Could not start the payment. Please try again.' }, 500)
  }
  const p = pay as { reference: string; amount: number; currency: string; credits: number; email: string }
  const returnUrl = `${site}/dashboard/credits?payment=${encodeURIComponent(p.reference)}`

  // 2. Ask the provider for a checkout page
  try {
    let url: string | undefined
    if (provider === 'paystack') {
      const res = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: p.email,
          amount: Math.round(Number(p.amount) * 100), // Paystack uses the smallest unit (kobo)
          currency: p.currency,
          reference: p.reference,
          callback_url: returnUrl,
          metadata: { credits: p.credits },
        }),
      })
      const data = await res.json()
      url = data?.data?.authorization_url
      if (!res.ok || !url) throw new Error(`Paystack: ${data?.message ?? res.status}`)
    } else {
      const res = await fetch('https://api.flutterwave.com/v3/payments', {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tx_ref: p.reference,
          amount: Number(p.amount),
          currency: p.currency,
          redirect_url: returnUrl,
          customer: { email: p.email },
          customizations: { title: 'MK Robot Builder', description: `${p.credits} credits` },
        }),
      })
      const data = await res.json()
      url = data?.data?.link
      if (!res.ok || !url) throw new Error(`Flutterwave: ${data?.message ?? res.status}`)
    }
    return json({ url, reference: p.reference })
  } catch (e) {
    console.error('provider init failed', e)
    await admin.rpc('fail_payment', { p_reference: p.reference, p_raw: { error: String(e) } })
    return json({ error: 'PROVIDER_ERROR', message: 'The payment provider is not responding. Please try again later.' }, 502)
  }
})
