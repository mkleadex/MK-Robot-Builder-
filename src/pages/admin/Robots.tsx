import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { searchTerm } from '../../lib/admin'
import type { RobotStatus } from '../../lib/types'
import { formatDate } from '../../lib/download'
import { Alert, Pager, Spinner } from '../../components/ui'
import StatusBadge from '../dashboard/StatusBadge'

const PAGE = 25

interface Row {
  id: string
  title: string
  status: RobotStatus
  file_name: string | null
  created_at: string
  owner: { id: string; email: string | null } | null
}

export default function Robots() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'all' | RobotStatus>('all')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(searchTerm(search))
      setPage(0)
    }, 350)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    setRows(null)
    // Search by robot name, file name, or the owner's email
    const ownerJoin = query.includes('@') ? 'owner:profiles!robots_user_id_fkey!inner(id, email)' : 'owner:profiles!robots_user_id_fkey(id, email)'
    let req = supabase
      .from('robots')
      .select(`id, title, status, file_name, created_at, ${ownerJoin}`, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(page * PAGE, page * PAGE + PAGE - 1)
    if (query.includes('@')) req = req.ilike('owner.email', `%${query}%`)
    else if (query) req = req.or(`title.ilike.*${query}*,file_name.ilike.*${query}*`)
    if (status !== 'all') req = req.eq('status', status)
    req.then(({ data, count, error }) => {
      if (error) setError(error.message)
      setRows((data as unknown as Row[]) ?? [])
      setTotal(count ?? 0)
    })
  }, [page, query, status])

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold">All robots</h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input type="search" className="input sm:w-72" placeholder="Robot name, file name or owner email…" value={search}
            onChange={(e) => setSearch(e.target.value)} aria-label="Search robots" />
          <select className="input sm:w-36" value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setPage(0) }} aria-label="Status filter">
            <option value="all">All statuses</option>
            <option value="ready">Ready</option>
            <option value="draft">Draft</option>
            <option value="building">Building</option>
            <option value="failed">Failed</option>
          </select>
        </div>
      </div>
      <p className="text-xs text-zinc-500">Tip: type a full or partial email with "@" to find all robots of one user.</p>

      {error && <Alert>{error}</Alert>}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-ink-700 text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-4 py-3 font-medium">Robot</th>
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-700">
            {rows === null ? (
              <tr><td colSpan={4} className="p-8 text-center text-gold-400"><Spinner className="mx-auto h-5 w-5" /></td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={4} className="p-8 text-center text-zinc-500">No robots found.</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-ink-850">
                  <td className="max-w-xs px-4 py-3">
                    <Link to={`/admin/robots/${r.id}`} className="block truncate font-medium text-zinc-100 hover:text-gold-300">{r.title}</Link>
                    {r.file_name && <p className="truncate font-mono text-xs text-zinc-500">{r.file_name}</p>}
                  </td>
                  <td className="px-4 py-3">
                    {r.owner ? <Link to={`/admin/users/${r.owner.id}`} className="text-zinc-300 hover:text-gold-300">{r.owner.email}</Link> : '—'}
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                  <td className="whitespace-nowrap px-4 py-3 text-zinc-400">{formatDate(r.created_at)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} pageSize={PAGE} total={total} onPage={setPage} />
    </div>
  )
}
