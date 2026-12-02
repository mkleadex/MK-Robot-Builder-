import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import type { Robot } from '../../lib/types'
import { formatDate } from '../../lib/download'
import { Alert, Spinner } from '../../components/ui'
import StatusBadge from './StatusBadge'
import { deleteRobot, downloadRobot } from './robotActions'

export default function MyRobots() {
  const { profile } = useAuth()
  const [robots, setRobots] = useState<Robot[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const userId = profile?.id
  const load = useCallback(async () => {
    if (!userId) return
    const { data, error } = await supabase
      .from('robots')
      .select('id, user_id, title, status, file_name, created_at, updated_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
    if (error) setError(error.message)
    setRobots((data as Robot[]) ?? [])
  }, [userId])

  useEffect(() => {
    load()
  }, [load])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (robots ?? []).filter((r) => !q || r.title.toLowerCase().includes(q) || (r.file_name ?? '').toLowerCase().includes(q))
  }, [robots, search])

  const onDownload = async (id: string) => {
    setBusyId(id)
    const err = await downloadRobot(id)
    setBusyId(null)
    if (err) setError(err)
  }

  const onDelete = async (r: Robot) => {
    if (!window.confirm(`Delete "${r.title}"? Its chat history, screenshots and code will be removed. This cannot be undone.`)) return
    setBusyId(r.id)
    const err = await deleteRobot(r.id)
    setBusyId(null)
    if (err) setError(err)
    else setRobots((list) => (list ?? []).filter((x) => x.id !== r.id))
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">My Robots</h1>
          <p className="mt-1 text-sm text-zinc-400">Every robot you've built. Download any of them again anytime.</p>
        </div>
        <Link to="/dashboard/new" className="btn-gold">+ New robot</Link>
      </div>

      {error && <Alert>{error}</Alert>}

      {robots && robots.length > 0 && (
        <input
          type="search"
          className="input max-w-sm"
          placeholder="Search by name…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search robots"
        />
      )}

      {robots === null ? (
        <div className="card flex justify-center p-10 text-gold-400"><Spinner /></div>
      ) : robots.length === 0 ? (
        <div className="card p-10 text-center">
          <p className="text-zinc-300">No robots yet.</p>
          <Link to="/dashboard/new" className="btn-gold mt-5">Build your first robot</Link>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card p-8 text-center text-sm text-zinc-400">No robots match "{search}".</div>
      ) : (
        <div className="card overflow-hidden">
          {/* Desktop table */}
          <table className="hidden w-full text-left text-sm md:table">
            <thead className="border-b border-ink-700 text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-5 py-3 font-medium">Name</th>
                <th className="px-5 py-3 font-medium">Created</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-ink-850">
                  <td className="max-w-xs px-5 py-4">
                    <Link to={`/dashboard/robots/${r.id}`} className="block truncate font-medium text-zinc-100 hover:text-gold-300">{r.title}</Link>
                    {r.file_name && <p className="truncate font-mono text-xs text-zinc-500">{r.file_name}</p>}
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-zinc-400">{formatDate(r.created_at)}</td>
                  <td className="px-5 py-4"><StatusBadge status={r.status} /></td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-2">
                      <Link to={`/dashboard/robots/${r.id}`} className="btn-ghost px-3 py-1.5 text-xs">Open</Link>
                      <button onClick={() => onDownload(r.id)} disabled={r.status !== 'ready' || busyId === r.id} className="btn-gold px-3 py-1.5 text-xs">
                        Download
                      </button>
                      <button onClick={() => onDelete(r)} disabled={busyId === r.id} className="btn px-2 py-1.5 text-xs text-zinc-500 hover:text-red-300" aria-label={`Delete ${r.title}`}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Phone cards */}
          <ul className="divide-y divide-ink-700 md:hidden">
            {filtered.map((r) => (
              <li key={r.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <Link to={`/dashboard/robots/${r.id}`} className="min-w-0">
                    <p className="truncate font-medium text-zinc-100">{r.title}</p>
                    <p className="text-xs text-zinc-500">{formatDate(r.created_at)}</p>
                  </Link>
                  <StatusBadge status={r.status} />
                </div>
                <div className="mt-3 flex gap-2">
                  <Link to={`/dashboard/robots/${r.id}`} className="btn-ghost flex-1 py-2 text-xs">Open</Link>
                  <button onClick={() => onDownload(r.id)} disabled={r.status !== 'ready' || busyId === r.id} className="btn-gold flex-1 py-2 text-xs">Download</button>
                  <button onClick={() => onDelete(r)} disabled={busyId === r.id} className="btn px-3 py-2 text-xs text-zinc-500 hover:text-red-300">Delete</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
