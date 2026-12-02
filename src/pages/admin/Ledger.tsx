import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { searchTerm, toCsv } from '../../lib/admin'
import { downloadTextFile, formatDate } from '../../lib/download'
import { Alert, Pager, Spinner } from '../../components/ui'

const PAGE = 50

interface Row {
  id: string
  amount: number
  reason: string
  actor: 'system' | 'admin'
  balance_after: number
  robot_id: string | null
  created_at: string
  user: { id: string; email: string | null } | null
  by: { email: string | null } | null
}

interface Filters {
  user: string // email search
  userId: string // exact user (from a user's page)
  actor: 'all' | 'system' | 'admin'
  sign: 'all' | 'in' | 'out'
  from: string
  to: string
}

/** Builds the database query for the current filters. */
function buildQuery(f: Filters, withCount: boolean) {
  const userJoin = f.user ? 'user:profiles!credit_transactions_user_id_fkey!inner(id, email)' : 'user:profiles!credit_transactions_user_id_fkey(id, email)'
  let q = supabase
    .from('credit_transactions')
    .select(`id, amount, reason, actor, balance_after, robot_id, created_at, ${userJoin}, by:profiles!credit_transactions_actor_id_fkey(email)`, withCount ? { count: 'exact' } : undefined)
    .order('created_at', { ascending: false })
  if (f.userId) q = q.eq('user_id', f.userId)
  if (f.user) q = q.ilike('user.email', `%${f.user}%`)
  if (f.actor !== 'all') q = q.eq('actor', f.actor)
  if (f.sign === 'in') q = q.gt('amount', 0)
  if (f.sign === 'out') q = q.lt('amount', 0)
  if (f.from) q = q.gte('created_at', new Date(`${f.from}T00:00:00`).toISOString())
  if (f.to) q = q.lt('created_at', new Date(new Date(`${f.to}T00:00:00`).getTime() + 86400000).toISOString())
  return q
}

export default function Ledger() {
  const [params, setParams] = useSearchParams()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [userInput, setUserInput] = useState('')
  const [filters, setFilters] = useState<Filters>({ user: '', userId: params.get('user') ?? '', actor: 'all', sign: 'all', from: '', to: '' })
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => ({ ...f, user: searchTerm(userInput) }))
      setPage(0)
    }, 350)
    return () => clearTimeout(t)
  }, [userInput])

  useEffect(() => {
    setRows(null)
    buildQuery(filters, true)
      .range(page * PAGE, page * PAGE + PAGE - 1)
      .then(({ data, count, error }) => {
        if (error) setError(error.message)
        setRows((data as unknown as Row[]) ?? [])
        setTotal(count ?? 0)
      })
  }, [filters, page])

  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => {
    setFilters((f) => ({ ...f, [k]: v }))
    setPage(0)
  }

  const exportCsv = async () => {
    setExporting(true)
    const { data } = await buildQuery(filters, false).limit(5000)
    setExporting(false)
    const list = (data as unknown as Row[]) ?? []
    const csv = toCsv(
      list.map((r) => ({
        date: r.created_at,
        user: r.user?.email ?? '',
        amount: r.amount,
        reason: r.reason,
        by: r.actor === 'admin' ? r.by?.email ?? 'admin' : 'system',
        balance_after: r.balance_after,
      })),
    )
    downloadTextFile(csv, `credit-transactions-${new Date().toISOString().slice(0, 10)}.csv`)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold">Credit transactions</h2>
        <button onClick={exportCsv} className="btn-ghost px-3 py-2 text-xs" disabled={exporting || total === 0}>
          {exporting ? <Spinner className="h-4 w-4" /> : null} Export CSV
        </button>
      </div>

      <div className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <input type="search" className="input" placeholder="User email…" value={userInput} onChange={(e) => setUserInput(e.target.value)} aria-label="User email" />
        <select className="input" value={filters.actor} onChange={(e) => set('actor', e.target.value as Filters['actor'])} aria-label="Done by">
          <option value="all">Done by: anyone</option>
          <option value="system">System (AI use, refunds, welcome)</option>
          <option value="admin">Admin</option>
        </select>
        <select className="input" value={filters.sign} onChange={(e) => set('sign', e.target.value as Filters['sign'])} aria-label="Direction">
          <option value="all">Added and spent</option>
          <option value="in">Added (+)</option>
          <option value="out">Spent / deducted (−)</option>
        </select>
        <label className="flex items-center gap-2 text-xs text-zinc-400">From <input type="date" className="input" value={filters.from} onChange={(e) => set('from', e.target.value)} /></label>
        <label className="flex items-center gap-2 text-xs text-zinc-400">To <input type="date" className="input" value={filters.to} onChange={(e) => set('to', e.target.value)} /></label>
      </div>

      {filters.userId && (
        <Alert kind="info">
          Showing one user only.{' '}
          <button className="link" onClick={() => { setParams({}); set('userId', '') }}>Show everyone</button>
        </Alert>
      )}
      {error && <Alert>{error}</Alert>}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-ink-700 text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Reason</th>
              <th className="px-4 py-3 font-medium">By</th>
              <th className="px-4 py-3 text-right font-medium">Amount</th>
              <th className="px-4 py-3 text-right font-medium">Balance after</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-700">
            {rows === null ? (
              <tr><td colSpan={6} className="p-8 text-center text-gold-400"><Spinner className="mx-auto h-5 w-5" /></td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={6} className="p-8 text-center text-zinc-500">No transactions match these filters.</td></tr>
            ) : (
              rows.map((t) => (
                <tr key={t.id} className="hover:bg-ink-850">
                  <td className="whitespace-nowrap px-4 py-2.5 text-zinc-400">{formatDate(t.created_at)}</td>
                  <td className="px-4 py-2.5">{t.user ? <Link to={`/admin/users/${t.user.id}`} className="text-zinc-200 hover:text-gold-300">{t.user.email}</Link> : '—'}</td>
                  <td className="px-4 py-2.5 text-zinc-300">
                    {t.reason}
                    {t.robot_id && <Link to={`/admin/robots/${t.robot_id}`} className="ml-2 text-xs text-gold-400 hover:underline">robot</Link>}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-zinc-400">{t.actor === 'admin' ? t.by?.email ?? 'admin' : 'system'}</td>
                  <td className={`whitespace-nowrap px-4 py-2.5 text-right font-semibold ${t.amount > 0 ? 'text-emerald-300' : 'text-red-300'}`}>{t.amount > 0 ? `+${t.amount}` : t.amount}</td>
                  <td className="px-4 py-2.5 text-right text-zinc-300">{t.balance_after}</td>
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
