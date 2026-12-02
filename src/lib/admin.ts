import { supabase } from './supabase'

/** Calls the "admin-users" Edge Function (needs Supabase Auth admin rights). */
export async function adminUpdateEmail(userId: string, email: string): Promise<string | null> {
  const { data: s } = await supabase.auth.getSession()
  try {
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        Authorization: `Bearer ${s.session?.access_token ?? ''}`,
      },
      body: JSON.stringify({ action: 'update_email', user_id: userId, email }),
    })
    if (res.status === 404) return 'The "admin-users" function is not deployed yet (see README step 8).'
    const data = await res.json().catch(() => ({}))
    return res.ok ? null : data.message ?? `Error ${res.status}`
  } catch {
    return 'Could not reach the server.'
  }
}

/** Database error codes -> plain English */
export function friendlyDbError(message: string): string {
  if (message.includes('BALANCE_WOULD_BE_NEGATIVE')) return "That would make the user's balance negative."
  if (message.includes('REASON_REQUIRED')) return 'Please write a reason (at least 3 characters).'
  if (message.includes('AMOUNT_MUST_NOT_BE_ZERO')) return 'Enter an amount greater than 0.'
  if (message.includes('NOT_ADMIN')) return 'Only admins can do this.'
  if (message.includes('CANNOT_BLOCK_YOURSELF')) return "You can't block your own account."
  if (message.includes('check constraint')) return 'One of the values is not allowed (check numbers and lengths).'
  return message
}

/** Escapes a value for a CSV file */
function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return ''
  const cols = Object.keys(rows[0])
  return [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n')
}

/** Makes text safe to use inside a PostgREST `or=(...ilike...)` search. */
export function searchTerm(q: string): string {
  return q.trim().replace(/[%_,()*\\]/g, ' ').replace(/\s+/g, ' ').slice(0, 80)
}
