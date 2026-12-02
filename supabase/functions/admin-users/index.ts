// =====================================================================
// MK Robot Builder - "admin-users" Edge Function
// Admin-only actions that need Supabase Auth admin rights:
//   { action: "update_email", user_id, email }
// The caller must be logged in as an ACTIVE admin.
// =====================================================================

import { createClient } from 'npm:@supabase/supabase-js@2.119.0'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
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

const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
})

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405)

  // 1. Who is calling, and are they an active admin?
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: auth } = await admin.auth.getUser(token)
  if (!auth?.user) return json({ error: 'UNAUTHORIZED', message: 'Please log in again.' }, 401)
  const { data: me } = await admin.from('profiles').select('role, status').eq('id', auth.user.id).single()
  if (me?.role !== 'admin' || me.status !== 'active') return json({ error: 'FORBIDDEN', message: 'Admins only.' }, 403)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'BAD_INPUT', message: 'Invalid request.' }, 400)
  }

  // 2. Actions
  if (body.action === 'update_email') {
    const userId = String(body.user_id ?? '')
    const email = String(body.email ?? '').trim().toLowerCase()
    if (!UUID.test(userId)) return json({ error: 'BAD_INPUT', message: 'Invalid user.' }, 400)
    if (!EMAIL.test(email) || email.length > 254) return json({ error: 'BAD_INPUT', message: 'Enter a valid email address.' }, 400)

    // email_confirm: true -> the new email works immediately (the admin vouches for it)
    const { error } = await admin.auth.admin.updateUserById(userId, { email, email_confirm: true })
    if (error) {
      const taken = /already|exists|registered/i.test(error.message)
      return json({ error: 'UPDATE_FAILED', message: taken ? 'Another account already uses this email.' : error.message }, 400)
    }
    // A database trigger copies the new email into profiles automatically.
    return json({ ok: true, email })
  }

  return json({ error: 'BAD_INPUT', message: 'Unknown action.' }, 400)
})
