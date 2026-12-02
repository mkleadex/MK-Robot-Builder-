// =====================================================================
// "flutterwave-webhook": Flutterwave calls this after a payment.
// In the Flutterwave dashboard -> Settings -> Webhooks:
//   URL:         https://YOUR_REF.supabase.co/functions/v1/flutterwave-webhook
//   Secret hash: any long random text; save the SAME text as the
//                Supabase secret FLW_SECRET_HASH.
//
// Safety:
//   1. The "verif-hash" header must equal FLW_SECRET_HASH.
//   2. We do NOT trust the event body: we ask Flutterwave's API again
//      ("verify transaction") for the real status, amount and currency.
//   3. complete_payment() adds credits only once per reference.
//
// STATUS: ready to test in Flutterwave TEST mode before going live.
// Check the Flutterwave docs when you switch on, in case their webhook
// signing method has changed.
// =====================================================================

import { admin, safeEqual, trimEvent } from '../_shared/common.ts'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const secretKey = Deno.env.get('FLW_SECRET_KEY')
  const secretHash = Deno.env.get('FLW_SECRET_HASH')
  if (!secretKey || !secretHash) return new Response('Not configured', { status: 503 })

  const hash = req.headers.get('verif-hash') ?? ''
  if (!safeEqual(hash, secretHash)) return new Response('Invalid signature', { status: 401 })

  let event: { event?: string; data?: { id?: number | string; tx_ref?: string } }
  try {
    event = await req.json()
  } catch {
    return new Response('Bad JSON', { status: 400 })
  }

  const txId = event.data?.id
  const reference = event.data?.tx_ref
  if (!txId || !reference?.startsWith('MKRB-')) return new Response('ignored', { status: 200 })

  try {
    const res = await fetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(String(txId))}/verify`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    })
    const body = await res.json()
    const tx = body?.data
    if (!res.ok || !tx) throw new Error(`verify failed: ${body?.message ?? res.status}`)
    if (tx.tx_ref !== reference) throw new Error('reference mismatch')

    if (tx.status === 'successful') {
      const { data, error } = await admin.rpc('complete_payment', {
        p_reference: reference,
        p_provider: 'flutterwave',
        p_amount: Number(tx.amount),
        p_currency: String(tx.currency ?? ''),
        p_raw: trimEvent({ event: event.event, data: tx }),
      })
      if (error) throw new Error(error.message)
      console.log('flutterwave payment', reference, data)
    } else if (tx.status === 'failed') {
      await admin.rpc('fail_payment', { p_reference: reference, p_raw: trimEvent({ event: event.event, data: tx }) })
    }
    return new Response('ok', { status: 200 })
  } catch (e) {
    console.error('flutterwave webhook error', reference, e)
    return new Response('error', { status: 500 })
  }
})
