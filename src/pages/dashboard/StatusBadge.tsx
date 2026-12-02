import type { RobotStatus } from '../../lib/types'

const STYLES: Record<RobotStatus, { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'border-ink-600 bg-ink-800 text-zinc-300' },
  building: { label: 'Building…', cls: 'border-sky-500/40 bg-sky-500/10 text-sky-300' },
  ready: { label: 'Ready', cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' },
  failed: { label: 'Failed', cls: 'border-red-500/40 bg-red-500/10 text-red-300' },
}

export default function StatusBadge({ status }: { status: RobotStatus }) {
  const s = STYLES[status] ?? STYLES.draft
  return <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>
}
