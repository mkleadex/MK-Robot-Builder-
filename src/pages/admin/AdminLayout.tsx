import { NavLink, Outlet } from 'react-router-dom'

const TABS = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/users', label: 'Users' },
  { to: '/admin/robots', label: 'Robots' },
  { to: '/admin/ledger', label: 'Credit transactions' },
  { to: '/admin/settings', label: 'Settings' },
  { to: '/admin/payments', label: 'Payments' },
]

/** Frame for every admin page. Only admins reach it (route + database both check). */
export default function AdminLayout() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-8">
      <div className="flex items-center gap-3">
        <span className="rounded-md bg-gold-400 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-ink-950">Admin</span>
        <h1 className="text-xl font-bold">Control panel</h1>
      </div>
      <nav className="-mx-4 mt-5 overflow-x-auto px-4" aria-label="Admin sections">
        <div className="flex min-w-max gap-1 border-b border-ink-700">
          {TABS.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) =>
                `-mb-px whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition ${
                  isActive ? 'border-gold-400 text-gold-400' : 'border-transparent text-zinc-400 hover:text-zinc-100'
                }`
              }
            >
              {t.label}
            </NavLink>
          ))}
        </div>
      </nav>
      <div className="pt-6">
        <Outlet />
      </div>
    </div>
  )
}
