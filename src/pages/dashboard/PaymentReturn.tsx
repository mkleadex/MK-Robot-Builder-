import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { Alert, Spinner } from '../../components/ui'

/**
 * Shown on /dashboard/credits?payment=MKRB-... after the user comes back
 * from Paystack / Flutterwave. The credits are added by the webhook, so we
 * check the payment status every few seconds for up to ~1 minute.
 */
export default function PaymentReturn({ onCredited }: { onCredited: () => void }) {
  const [params, setParams] = useSearchParams()
  const reference = params.get('payment')
  const { refreshProfile } = useAuth()
  const [state, setState] = useState<'checking' | 'success' | 'failed' | 'slow'>('checking')
  const [credits, setCredits] = useState(0)

  useEffect(() => {
    if (!reference || !/^MKRB-[A-Z0-9]+$/.test(reference)) return
    let tries = 0
    let stop = false
    const check = async () => {
      if (stop) return
      tries++
      const { data } = await supabase.from('payments').select('status, credits').eq('reference', reference).maybeSingle()
      if (data?.status === 'success') {
        setCredits(data.credits)
        setState('success')
        refreshProfile()
        onCredited()
        return
      }
      if (data?.status === 'failed') return setState('failed')
      if (tries >= 20) return setState('slow')
      setTimeout(check, 3000)
    }
    check()
    return () => {
      stop = true
    }
  }, [reference, refreshProfile, onCredited])

  if (!reference) return null
  const close = (
    <button className="link ml-2" onClick={() => setParams({})}>
      Close
    </button>
  )

  if (state === 'checking') {
    return (
      <Alert kind="info">
        <span className="flex items-center gap-2"><Spinner className="h-4 w-4" /> Confirming your payment… this usually takes a few seconds.</span>
      </Alert>
    )
  }
  if (state === 'success') return <Alert kind="success">Payment received! {credits} credits were added to your balance.{close}</Alert>
  if (state === 'failed') return <Alert>This payment was not completed, so no credits were added. You were not charged twice.{close}</Alert>
  return (
    <Alert kind="info">
      We haven't received confirmation yet. If you paid, your credits will appear automatically within a few minutes. If they don't, contact the admin
      with reference <strong>{reference}</strong>.{close}
    </Alert>
  )
}
