import { useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

/** Gold robot logo + name */
export function Logo({ small = false }: { small?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="MK Robot Builder home">
      <svg viewBox="0 0 64 64" className={small ? 'h-7 w-7' : 'h-9 w-9'} aria-hidden>
        <rect width="64" height="64" rx="14" fill="#15151c" />
        <rect x="14" y="20" width="36" height="28" rx="8" fill="none" stroke="#e8b84a" strokeWidth="4" />
        <circle cx="25" cy="34" r="4" fill="#e8b84a" />
        <circle cx="39" cy="34" r="4" fill="#e8b84a" />
        <path d="M32 20v-8" stroke="#e8b84a" strokeWidth="4" strokeLinecap="round" />
        <circle cx="32" cy="10" r="3" fill="#e8b84a" />
      </svg>
      <span className="font-display text-lg font-bold tracking-tight text-zinc-50">
        MK <span className="text-gold-400">Robot</span> Builder
      </span>
    </Link>
  )
}

export function Spinner({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

export function FullPageSpinner() {
  return (
    <div className="flex min-h-[60dvh] items-center justify-center text-gold-400" role="status">
      <Spinner className="h-8 w-8" />
      <span className="sr-only">Loading…</span>
    </div>
  )
}

export function Alert({ kind = 'error', children }: { kind?: 'error' | 'success' | 'info'; children: ReactNode }) {
  const styles = {
    error: 'border-red-500/40 bg-red-500/10 text-red-200',
    success: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200',
    info: 'border-gold-400/40 bg-gold-400/10 text-gold-200',
  }[kind]
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${styles}`}>
      {children}
    </div>
  )
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string | null
  hint?: string
}

/** A labelled text input with an error message under it. */
export function Field({ label, error, hint, id, type, ...rest }: FieldProps) {
  const inputId = id ?? rest.name
  const [show, setShow] = useState(false)
  const isPassword = type === 'password'
  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-medium text-zinc-200">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          type={isPassword && show ? 'text' : type}
          className={`input ${isPassword ? 'pr-16' : ''} ${error ? 'border-red-500/70' : ''}`}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-error` : undefined}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute inset-y-0 right-3 my-auto h-7 rounded-md px-2 text-xs font-medium text-zinc-400 hover:text-gold-300"
          >
            {show ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
      {error ? (
        <p id={`${inputId}-error`} className="text-xs text-red-300">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-zinc-500">{hint}</p>
      ) : null}
    </div>
  )
}

/** "Showing 1–25 of 230" with Previous / Next buttons */
export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : page * pageSize + 1
  const to = Math.min(total, (page + 1) * pageSize)
  return (
    <div className="flex items-center justify-between gap-3 text-sm text-zinc-400">
      <span>
        {from}–{to} of {total}
      </span>
      <div className="flex gap-2">
        <button className="btn-ghost px-3 py-1.5 text-xs" disabled={page === 0} onClick={() => onPage(page - 1)}>
          ← Previous
        </button>
        <button className="btn-ghost px-3 py-1.5 text-xs" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>
          Next →
        </button>
      </div>
    </div>
  )
}

/** Centered card used by login / register / password pages. */
export function AuthCard({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col px-4 py-12 sm:py-16">
      <div className="card p-6 shadow-2xl shadow-black/40 sm:p-8">
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm text-zinc-400">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </div>
  )
}
