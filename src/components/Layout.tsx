import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Logo } from './ui'

function Navbar() {
  const { session, isAdmin, signOut } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'text-gold-400' : 'text-zinc-300 hover:text-white'}`

  const handleSignOut = async () => {
    await signOut()
    setOpen(false)
    navigate('/')
  }

  const sectionLinks = (
    <>
      <a href="/#how" className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-300 hover:text-white" onClick={() => setOpen(false)}>How it works</a>
      <a href="/#pricing" className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-300 hover:text-white" onClick={() => setOpen(false)}>Pricing</a>
      <a href="/#faq" className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-300 hover:text-white" onClick={() => setOpen(false)}>FAQ</a>
    </>
  )

  const links = session ? (
    <>
      <NavLink to="/dashboard" className={linkClass} onClick={() => setOpen(false)}>
        Dashboard
      </NavLink>
      {isAdmin && (
        <NavLink to="/admin" className={linkClass} onClick={() => setOpen(false)}>
          Admin
        </NavLink>
      )}
      <button onClick={handleSignOut} className="btn-ghost py-2">
        Log out
      </button>
    </>
  ) : (
    <>
      {sectionLinks}
      <NavLink to="/login" className={linkClass} onClick={() => setOpen(false)}>
        Log in
      </NavLink>
      <Link to="/register" className="btn-gold py-2" onClick={() => setOpen(false)}>
        Get started
      </Link>
    </>
  )

  return (
    <header className="sticky top-0 z-40 border-b border-ink-800 bg-ink-950/85 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Logo />
        <div className="hidden items-center gap-1 md:flex">{links}</div>
        <button
          className="rounded-lg p-2 text-zinc-300 md:hidden"
          onClick={() => setOpen((o) => !o)}
          aria-label="Open menu"
          aria-expanded={open}
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2">
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </nav>
      {open && <div className="flex flex-col gap-2 border-t border-ink-800 px-4 py-4 md:hidden">{links}</div>}
    </header>
  )
}

function Footer() {
  return (
    <footer className="mt-auto border-t border-ink-800 bg-ink-950">
      <div className="mx-auto max-w-6xl px-4 py-10">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <Logo small />
          <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <Link to="/terms" className="text-zinc-400 hover:text-gold-300">Terms</Link>
            <Link to="/privacy" className="text-zinc-400 hover:text-gold-300">Privacy Policy</Link>
            <Link to="/risk-disclaimer" className="text-zinc-400 hover:text-gold-300">Risk Disclaimer</Link>
          </nav>
        </div>
        <p className="mt-8 rounded-xl border border-ink-700 bg-ink-900 p-4 text-xs leading-relaxed text-zinc-400">
          <strong className="text-gold-300">Risk warning:</strong> Trading forex, CFDs, crypto and other leveraged products
          carries a high level of risk and may not be suitable for everyone. You can lose some or all of your money.
          Robots built with MK Robot Builder come with no promise of profit. Past or tested results do not guarantee
          future results. Always test every robot on a demo account first.
        </p>
        <p className="mt-6 text-xs text-zinc-500">© {new Date().getFullYear()} MK Robot Builder. All rights reserved.</p>
      </div>
    </footer>
  )
}

/** Page frame: navbar on top, page in the middle, footer at the bottom. */
export default function Layout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
