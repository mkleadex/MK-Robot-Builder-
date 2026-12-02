import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { PublicSettings } from './types'

// Used if the database can't be reached, so pages still render.
export const FALLBACK_SETTINGS: PublicSettings = {
  build_cost: 10,
  fix_cost: 2,
  chat_cost: 0,
  starting_credits: 0,
  payments_enabled: false,
  payment_provider: 'none',
  contact_whatsapp: '',
  contact_phone: '',
  contact_message: 'Contact admin to buy credits.',
  currency: 'NGN',
  credit_packages: [],
}

/** 5000 + "NGN" -> "₦5,000" */
export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount)
  } catch {
    return `${currency} ${amount.toLocaleString()}`
  }
}

let cache: Promise<PublicSettings> | null = null

/** Loads prices and contact details once and shares them with every page. */
export function loadPublicSettings(force = false): Promise<PublicSettings> {
  if (!cache || force) {
    cache = Promise.resolve(supabase.rpc('get_public_settings')).then(({ data, error }) => {
      if (error || !data) {
        cache = null // try again next time
        return FALLBACK_SETTINGS
      }
      return { ...FALLBACK_SETTINGS, ...(data as PublicSettings) }
    })
  }
  return cache
}

export function usePublicSettings(): { settings: PublicSettings; loaded: boolean } {
  const [settings, setSettings] = useState<PublicSettings>(FALLBACK_SETTINGS)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let alive = true
    loadPublicSettings().then((s) => {
      if (alive) {
        setSettings(s)
        setLoaded(true)
      }
    })
    return () => {
      alive = false
    }
  }, [])
  return { settings, loaded }
}

/** "free" for 0, otherwise "10 credits" / "1 credit" */
export function creditsLabel(n: number): string {
  if (n === 0) return 'Free'
  return `${n} credit${n === 1 ? '' : 's'}`
}
