import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import PaymentReturn from './PaymentReturn'
import { useAuth } from '../../context/AuthContext'
import { creditsLabel, usePublicSettings } from '../../lib/settings'
import type { CreditTransaction } from '../../lib/types'
import { formatDate } from '../../lib/download'
import BuyCredits from '../../components/BuyCredits'
import { Spinner } from '../../components/ui'

export default function Credits() {
  const { profile } = useAuth()
  const { settings } = usePublicSettings()
  const [rows, setRows] = useState<CreditTransaction[] | null>(null)

  const userId = profile?.id
  const loadHistory = useCallback(() => {
    if (!userId) return
    supabase
      .from('credit_transactions')
      .select('id, user_id, amount, reason, actor, balance_after, robot_id, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data }) => setRows((data as CreditTransaction[]) ?? []))
  }, [userId])

  useEffect(() => {
    loadHistory()
  }, [loadHistory])

  const prices = [
    { label: 'New robot build', value: settings.build_cost },
    { label: 'Error fix', value: settings.fix_cost },
    { label: 'Chat message (no code)', value: settings.chat_cost },
  ]

  return (
    <div className="space-y-8">
      <PaymentReturn onCredited={loadHistory} />
      <div className="grid gap-5 lg:grid-cols-2">
        <BuyCredits settings={settings} />
        <div className="card p-6">
          <h3 className="text-lg font-semibold">Prices</h3>
          <ul className="mt-4 divide-y divide-ink-700 text-sm">
            {prices.map((p) => (
              <li key={p.label} className="flex justify-between py-2.5">
                <span className="text-zinc-400">{p.label}</span>
                <span className="font-semibold text-zinc-100">{creditsLabel(p.value)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-zinc-500">If the AI fails to answer, your credits are refunded automatically.</p>
        </div>
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Credit history</h2>
        {rows === null ? (
          <div className="card flex justify-center p-8 text-gold-400"><Spinner /></div>
        ) : rows.length === 0 ? (
          <div className="card p-8 text-center text-sm text-zinc-400">No credit activity yet.</div>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="border-b border-ink-700 text-xs uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-5 py-3 font-medium">Description</th>
                  <th className="px-5 py-3 text-right font-medium">Amount</th>
                  <th className="px-5 py-3 text-right font-medium">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-700">
                {rows.map((t) => (
                  <tr key={t.id}>
                    <td className="whitespace-nowrap px-5 py-3 text-zinc-400">{formatDate(t.created_at)}</td>
                    <td className="px-5 py-3 text-zinc-200">
                      {t.reason}
                      {t.actor === 'admin' && <span className="ml-2 rounded bg-ink-700 px-1.5 py-0.5 text-[10px] uppercase text-zinc-400">admin</span>}
                    </td>
                    <td className={`whitespace-nowrap px-5 py-3 text-right font-semibold ${t.amount > 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                      {t.amount > 0 ? `+${t.amount}` : t.amount}
                    </td>
                    <td className="px-5 py-3 text-right text-zinc-300">{t.balance_after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
