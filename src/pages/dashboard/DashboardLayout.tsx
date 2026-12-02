import { useEffect } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { Alert } from '../../components/ui'

const TABS = [
  { to: '/dashboard', label: 'Overview', end: true },
  { to: '/dashboard/build', label: 'New Robot' },
  { to: '/dashboard/fix', label: 'Fix an error' },
  { to: '/dashboard/robots', label: 'My Robots' },
  { to: '/dashboard/credits', label: 'Credits' },
  { to: '/dashboard/guide', label: 'Install guide' },
]

/** Frame around every dashboard page: credit balance on top, tabs below. */
export default function DashboardLayout() {
  const { profile, refreshProfile } = useAuth()

  // Get a fresh balance every time the dashboard opens.
  useEffect(() => {
    refreshProfile()
  }, [refreshProfile])

  if (!profile) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <Alert>
          Your profile could not be loaded. If you just set up the database, make sure all migration files were run,
          then log out and register again.
        </Alert>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
      {/* Credit balance bar */}
      <div className="card flex items-center justify-between gap-4 bg-[radial-gradient(ellipse_at_left,rgba(232,184,74,0.12),transparent_60%)] px-5 py-4">
        <div className="flex items-center gap-4">
          <span className="hidden h-11 w-11 items-center justify-center rounded-xl bg-gold-400/15 text-gold-400 sm:flex">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <circle cx="12" cy="12" r="8" />
              <path d="M12 8v8M9.5 10.5h4a1.5 1.5 0 010 3h-3" strokeLinecap="round" />
            </svg>
          </span>
          <div>
            <p className="text-xs uppercase tracking-wider text-zinc-400">Credit balance</p>
            <p className="font-display text-3xl font-bold leading-tight text-gold-400">{profile.credits}</p>
          </div>
        </div>
        <Link to="/dashboard/credits" className="btn-ghost px-4 py-2 text-xs sm:text-sm">
          Buy credits
        </Link>
      </div>

      {profile.status === 'blocked' && (
        <div className="mt-4">
          <Alert>Your account is blocked, so you can't use the AI builder. Please contact the admin.</Alert>
        </div>
      )}

      {/* Tabs (scroll sideways on phones) */}
      <nav className="-mx-4 mt-6 overflow-x-auto px-4" aria-label="Dashboard sections">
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
