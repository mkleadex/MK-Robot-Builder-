// =====================================================================
// "paystack-webhook": Paystack calls this after a payment.
// Set this URL in Paystack -> Settings -> API Keys & Webhooks:
//   https://YOUR_REF.supabase.co/functions/v1/paystack-webhook
//
// Safety:
//   1. The x-paystack-signature header must match an HMAC-SHA512 of the
//      body made with our secret key (proves it came from Paystack).
//   2. We do NOT trust the event body: we ask Paystack's API again
//      ("verify transaction") for the real status, amount and currency.
//   3. complete_payment() adds credits only once per reference.
//
// STATUS: ready to test in Paystack TEST mode before going live.
// =====================================================================

import { admin, hmacSha512Hex, safeEqual, trimEvent } from '../_shared/common.ts'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const secret = Deno.env.get('PAYSTACK_SECRET_KEY')
  if (!secret) return new Response('Not configured', { status: 503 })

  const raw = await req.text()
  const signature = req.headers.get('x-paystack-signature') ?? ''
  const expected = await hmacSha512Hex(secret, raw)
  if (!safeEqual(signature, expected)) return new Response('Invalid signature', { status: 401 })

  let event: { event?: string; data?: { reference?: string } }
  try {
    event = JSON.parse(raw)
  } catch {
    return new Response('Bad JSON', { status: 400 })
  }

  const reference = event.data?.reference
  // We only care about successful charges for our own references.
  if (event.event !== 'charge.success' || !reference?.startsWith('MKRB-')) return new Response('ignored', { status: 200 })

  try {
    const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret}` },
    })
    const body = await res.json()
    const tx = body?.data
    if (!res.ok || !tx) throw new Error(`verify failed: ${body?.message ?? res.status}`)

    if (tx.status === 'success' && tx.reference === reference) {
      const { data, error } = await admin.rpc('complete_payment', {
        p_reference: reference,
        p_provider: 'paystack',
        p_amount: Number(tx.amount) / 100, // kobo -> naira
        p_currency: String(tx.currency ?? ''),
        p_raw: trimEvent({ event: event.event, data: tx }),
      })
      if (error) throw new Error(error.message)
      console.log('paystack payment', reference, data)
    } else if (['failed', 'abandoned', 'reversed'].includes(tx.status)) {
      await admin.rpc('fail_payment', { p_reference: reference, p_raw: trimEvent({ event: event.event, data: tx }) })
    }
    return new Response('ok', { status: 200 })
  } catch (e) {
    console.error('paystack webhook error', reference, e)
    // 500 makes Paystack retry later, which is what we want for temporary errors.
    return new Response('error', { status: 500 })
  }
})
