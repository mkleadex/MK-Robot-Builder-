import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { searchTerm } from '../../lib/admin'
import type { Profile } from '../../lib/types'
import { formatDate } from '../../lib/download'
import { Alert, Pager, Spinner } from '../../components/ui'

const PAGE = 25

export default function Users() {
  const [rows, setRows] = useState<Profile[] | null>(null)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'all' | 'active' | 'blocked'>('all')
  const [error, setError] = useState<string | null>(null)

  // Wait until typing stops before searching
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(searchTerm(search))
      setPage(0)
    }, 350)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    setRows(null)
    let req = supabase
      .from('profiles')
      .select('id, email, phone, role, status, credits, created_at', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(page * PAGE, page * PAGE + PAGE - 1)
    if (query) req = req.or(`email.ilike.*${query}*,phone.ilike.*${query}*`)
    if (status !== 'all') req = req.eq('status', status)
    req.then(({ data, count, error }) => {
      if (error) setError(error.message)
      setRows((data as Profile[]) ?? [])
      setTotal(count ?? 0)
    })
  }, [page, query, status])

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold">Users</h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input type="search" className="input sm:w-72" placeholder="Search email or phone…" value={search}
            onChange={(e) => setSearch(e.target.value)} aria-label="Search users" />
          <select className="input sm:w-36" value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setPage(0) }} aria-label="Status filter">
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="blocked">Blocked</option>
          </select>
        </div>
      </div>

      {error && <Alert>{error}</Alert>}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-ink-700 text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-4 py-3 font-medium">Email</th>
              <th className="px-4 py-3 font-medium">Phone</th>
              <th className="px-4 py-3 text-right font-medium">Credits</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Joined</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-700">
            {rows === null ? (
              <tr><td colSpan={5} className="p-8 text-center text-gold-400"><Spinner className="mx-auto h-5 w-5" /></td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={5} className="p-8 text-center text-zinc-500">No users found.</td></tr>
            ) : (
              rows.map((u) => (
                <tr key={u.id} className="hover:bg-ink-850">
                  <td className="px-4 py-3">
                    <Link to={`/admin/users/${u.id}`} className="font-medium text-zinc-100 hover:text-gold-300">{u.email}</Link>
                    {u.role === 'admin' && <span className="ml-2 rounded bg-gold-400/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-gold-300">admin</span>}
                  </td>
                  <td className="px-4 py-3 text-zinc-400">{u.phone ?? '—'}</td>
                  <td className="px-4 py-3 text-right font-semibold text-gold-400">{u.credits}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full border px-2 py-0.5 text-xs ${u.status === 'active' ? 'border-emerald-500/40 text-emerald-300' : 'border-red-500/40 text-red-300'}`}>{u.status}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-zinc-400">{formatDate(u.created_at)}</td>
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
