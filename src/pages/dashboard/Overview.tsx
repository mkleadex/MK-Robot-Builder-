import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { creditsLabel, usePublicSettings } from '../../lib/settings'
import type { Robot } from '../../lib/types'
import { formatDate } from '../../lib/download'
import { Spinner } from '../../components/ui'
import StatusBadge from './StatusBadge'

export default function Overview() {
  const { profile } = useAuth()
  const { settings } = usePublicSettings()
  const [recent, setRecent] = useState<Robot[] | null>(null)

  const userId = profile?.id
  useEffect(() => {
    if (!userId) return
    // Filter by user: admins are allowed to read everyone's robots, but this page shows only yours.
    supabase
      .from('robots')
      .select('id, user_id, title, status, file_name, created_at, updated_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(5)
      .then(({ data }) => setRecent((data as Robot[]) ?? []))
  }, [userId])

  const actions = [
    { to: '/dashboard/new', title: 'Build a new robot', text: `Describe your strategy and chat with the AI. ${creditsLabel(settings.build_cost)} per build.`, primary: true },
    { to: '/dashboard/fix', title: 'Fix a compile error', text: `Paste MetaEditor errors and get a corrected file. ${creditsLabel(settings.fix_cost)}.` },
    { to: '/dashboard/guide', title: 'How to install', text: 'Put your robot into MetaTrader 5 step by step.' },
  ]

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Welcome{profile?.email ? `, ${profile.email.split('@')[0]}` : ''} 👋</h1>
        <p className="mt-1 text-sm text-zinc-400">What would you like to do today?</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {actions.map((a) => (
          <Link
            key={a.to}
            to={a.to}
            className={`card group p-6 transition hover:-translate-y-0.5 hover:border-gold-400/50 ${a.primary ? 'border-gold-400/40' : ''}`}
          >
            <h2 className={`text-lg font-semibold ${a.primary ? 'text-gold-400' : ''}`}>{a.title}</h2>
            <p className="mt-2 text-sm text-zinc-400">{a.text}</p>
            <span className="mt-4 inline-block text-sm font-medium text-gold-400 transition group-hover:translate-x-1">Open →</span>
          </Link>
        ))}
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Recent robots</h2>
          <Link to="/dashboard/robots" className="link text-sm">See all</Link>
        </div>
        {recent === null ? (
          <div className="card flex justify-center p-8 text-gold-400"><Spinner /></div>
        ) : recent.length === 0 ? (
          <div className="card p-8 text-center text-sm text-zinc-400">
            You haven't built a robot yet. <Link to="/dashboard/new" className="link">Build your first one</Link>.
          </div>
        ) : (
          <ul className="card divide-y divide-ink-700">
            {recent.map((r) => (
              <li key={r.id}>
                <Link to={`/dashboard/robots/${r.id}`} className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-ink-850">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-zinc-100">{r.title}</p>
                    <p className="text-xs text-zinc-500">{formatDate(r.created_at)}</p>
                  </div>
                  <StatusBadge status={r.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
