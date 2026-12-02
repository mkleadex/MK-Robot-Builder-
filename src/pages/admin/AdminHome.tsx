import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import type { AdminStats } from '../../lib/types'
import { formatDate } from '../../lib/download'
import { Alert, FullPageSpinner } from '../../components/ui'
import StatusBadge from '../dashboard/StatusBadge'

interface RecentRobot {
  id: string
  title: string
  status: 'draft' | 'building' | 'ready' | 'failed'
  created_at: string
  owner: { email: string | null } | null
}

interface RecentUser {
  id: string
  email: string | null
  credits: number
  created_at: string
}

export default function AdminHome() {
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [robots, setRobots] = useState<RecentRobot[]>([])
  const [users, setUsers] = useState<RecentUser[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase.rpc('admin_stats').then(({ data, error }) => {
      if (error) setError(error.message)
      else setStats(data as AdminStats)
    })
    supabase
      .from('robots')
      .select('id, title, status, created_at, owner:profiles!robots_user_id_fkey(email)')
      .order('created_at', { ascending: false })
      .limit(8)
      .then(({ data }) => setRobots((data as unknown as RecentRobot[]) ?? []))
    supabase
      .from('profiles')
      .select('id, email, credits, created_at')
      .order('created_at', { ascending: false })
      .limit(8)
      .then(({ data }) => setUsers((data as RecentUser[]) ?? []))
  }, [])

  if (error) return <Alert>{error}</Alert>
  if (!stats) return <FullPageSpinner />

  const tiles = [
    { label: 'Total users', value: stats.total_users, to: '/admin/users' },
    { label: 'Robots built', value: stats.total_robots, to: '/admin/robots' },
    { label: 'Credits used today', value: stats.credits_used_today, to: '/admin/ledger' },
    { label: 'Credits used this month', value: stats.credits_used_month, to: '/admin/ledger' },
    { label: 'Blocked users', value: stats.blocked_users, to: '/admin/users' },
  ]

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        {tiles.map((t) => (
          <Link key={t.label} to={t.to} className="card p-5 transition hover:border-gold-400/40">
            <p className="text-xs text-zinc-400">{t.label}</p>
            <p className="mt-1 font-display text-3xl font-bold text-gold-400">{t.value.toLocaleString()}</p>
          </Link>
        ))}
      </div>
      <p className="-mt-5 text-xs text-zinc-500">"Credits used" = credits spent on the AI minus automatic refunds. Days and months are in UTC.</p>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Latest robots</h2>
            <Link to="/admin/robots" className="link text-sm">All robots</Link>
          </div>
          <ul className="card divide-y divide-ink-700">
            {robots.length === 0 && <li className="p-5 text-sm text-zinc-500">No robots yet.</li>}
            {robots.map((r) => (
              <li key={r.id}>
                <Link to={`/admin/robots/${r.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-ink-850">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-100">{r.title}</p>
                    <p className="truncate text-xs text-zinc-500">{r.owner?.email} · {formatDate(r.created_at)}</p>
                  </div>
                  <StatusBadge status={r.status} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Newest users</h2>
            <Link to="/admin/users" className="link text-sm">All users</Link>
          </div>
          <ul className="card divide-y divide-ink-700">
            {users.map((u) => (
              <li key={u.id}>
                <Link to={`/admin/users/${u.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-ink-850">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-100">{u.email}</p>
                    <p className="text-xs text-zinc-500">Joined {formatDate(u.created_at)}</p>
                  </div>
                  <span className="text-sm font-semibold text-gold-400">{u.credits} cr</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
