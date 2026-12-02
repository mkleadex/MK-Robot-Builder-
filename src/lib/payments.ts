import { supabase } from './supabase'

/** Asks the server to start an online payment. Returns the checkout URL, or an error message. */
export async function startPayment(packageIndex: number): Promise<{ url?: string; error?: string }> {
  const { data: s } = await supabase.auth.getSession()
  try {
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/payments-init`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        Authorization: `Bearer ${s.session?.access_token ?? ''}`,
      },
      body: JSON.stringify({ package_index: packageIndex }),
    })
    if (res.status === 404) return { error: 'Online payment is not set up yet. Please contact the admin.' }
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.url) return { error: data.message ?? 'Could not start the payment.' }
    return { url: data.url }
  } catch {
    return { error: 'Cannot reach the server. Check your internet connection.' }
  }
}
