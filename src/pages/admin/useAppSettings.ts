import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { loadPublicSettings } from '../../lib/settings'
import { friendlyDbError } from '../../lib/admin'
import type { AppSettings } from '../../lib/types'

/** Loads and saves the single app_settings row (admins only, enforced by the database). */
export function useAppSettings() {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('app_settings').select('*').eq('id', true).single()
    if (error) setError(error.message)
    else setSettings(data as AppSettings)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const save = useCallback(async (changes: Partial<AppSettings>): Promise<string | null> => {
    const { data, error } = await supabase.from('app_settings').update(changes).eq('id', true).select('*').single()
    if (error) return friendlyDbError(error.message)
    setSettings(data as AppSettings)
    loadPublicSettings(true) // refresh prices shown elsewhere on the site
    return null
  }, [])

  return { settings, error, save }
}
