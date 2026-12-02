import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// These come from the .env file (on your computer) or from Netlify's
// environment variables (online). They are public-safe values.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** false when the .env values are missing, so the app can show a help page instead of crashing. */
export const isSupabaseConfigured = Boolean(
  url && anonKey && url.startsWith('https://') && !url.includes('your-project-ref'),
)

export const supabase: SupabaseClient = isSupabaseConfigured
  ? createClient(url!, anonKey!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : (null as unknown as SupabaseClient)
