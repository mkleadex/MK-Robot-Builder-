// Small helpers shared by the payment Edge Functions.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0'

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}

function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (keys) {
    try {
      return JSON.parse(keys).default
    } catch { /* fall through */ }
  }
  throw new Error('Missing Supabase service key')
}

/** Database client with full rights. Server-side only. */
export const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
})

/** Compares two strings in constant time (for signatures). */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/** HMAC-SHA512 of a text, as lowercase hex (Paystack signatures). */
export async function hmacSha512Hex(secret: string, text: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(text))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Keeps only small, useful parts of a provider event for the payments table. */
export function trimEvent(event: unknown): Record<string, unknown> {
  const e = (event ?? {}) as Record<string, unknown>
  const d = (e.data ?? {}) as Record<string, unknown>
  return {
    event: e.event ?? e.type ?? null,
    id: d.id ?? null,
    reference: d.reference ?? d.tx_ref ?? null,
    status: d.status ?? null,
    amount: d.amount ?? null,
    currency: d.currency ?? null,
    channel: d.channel ?? d.payment_type ?? null,
    paid_at: d.paid_at ?? d.created_at ?? null,
  }
}
