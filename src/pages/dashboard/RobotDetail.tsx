import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import type { ChatMessage, Robot } from '../../lib/types'
import { formatDate, mq5FileName } from '../../lib/download'
import CodeViewer from '../../components/CodeViewer'
import InstallGuide from '../../components/InstallGuide'
import { Alert, FullPageSpinner } from '../../components/ui'
import StatusBadge from './StatusBadge'
import { deleteRobot, renameRobot } from './robotActions'

/** One robot: its code (with Copy / Download), chat history and install steps. */
export default function RobotDetail() {
  const { id } = useParams<{ id: string }>()
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [robot, setRobot] = useState<Robot | null | undefined>(undefined)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState('')

  useEffect(() => {
    if (!id || !profile) return
    Promise.all([
      supabase.from('robots').select('*').eq('id', id).eq('user_id', profile.id).maybeSingle(),
      supabase.from('messages').select('id, robot_id, role, kind, content, created_at').eq('robot_id', id).order('created_at'),
    ]).then(([r, m]) => {
      if (r.error) setError(r.error.message)
      setRobot((r.data as Robot | null) ?? null)
      setTitle(r.data?.title ?? '')
      setMessages((m.data as ChatMessage[]) ?? [])
    })
  }, [id, profile])

  if (robot === undefined) return <FullPageSpinner />
  if (robot === null) {
    return (
      <div className="card p-10 text-center">
        <p className="text-zinc-300">{error ?? 'Robot not found.'}</p>
        <Link to="/dashboard/robots" className="btn-ghost mt-5">Back to My Robots</Link>
      </div>
    )
  }

  const fileName = mq5FileName(robot.file_name, robot.title)

  const onRename = async (e: FormEvent) => {
    e.preventDefault()
    const err = await renameRobot(robot.id, title)
    if (err) return setError(err)
    setRobot({ ...robot, title: title.trim() })
    setEditing(false)
  }

  const onDelete = async () => {
    if (!window.confirm(`Delete "${robot.title}"? This cannot be undone.`)) return
    const err = await deleteRobot(robot.id)
    if (err) setError(err)
    else navigate('/dashboard/robots')
  }

  return (
    <div className="space-y-6">
      <Link to="/dashboard/robots" className="text-sm text-zinc-400 hover:text-gold-300">← My Robots</Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          {editing ? (
            <form onSubmit={onRename} className="flex max-w-lg gap-2">
              <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} autoFocus aria-label="Robot name" />
              <button className="btn-gold" type="submit">Save</button>
              <button className="btn-ghost" type="button" onClick={() => { setEditing(false); setTitle(robot.title) }}>Cancel</button>
            </form>
          ) : (
            <div className="flex items-center gap-3">
              <h1 className="truncate text-2xl font-bold">{robot.title}</h1>
              <button onClick={() => setEditing(true)} className="text-xs text-zinc-500 hover:text-gold-300">Rename</button>
            </div>
          )}
          <div className="mt-2 flex items-center gap-3 text-sm text-zinc-500">
            <StatusBadge status={robot.status} />
            <span>Created {formatDate(robot.created_at)}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link to={`/dashboard/build/${robot.id}`} className="btn-gold px-4 py-2 text-sm">Open in builder</Link>
          {robot.mq5_code && <Link to={`/dashboard/fix?robot=${robot.id}`} className="btn-ghost px-4 py-2 text-sm">Fix errors</Link>}
          <button onClick={onDelete} className="btn px-3 py-2 text-sm text-zinc-500 hover:text-red-300">Delete</button>
        </div>
      </div>

      {error && <Alert>{error}</Alert>}

      {robot.mq5_code ? (
        <CodeViewer code={robot.mq5_code} fileName={fileName} />
      ) : (
        <div className="card p-8 text-center text-sm text-zinc-400">
          This robot has no code yet. <Link to={`/dashboard/build/${robot.id}`} className="link">Continue the chat in the builder</Link> to finish it.
        </div>
      )}

      {messages.length > 0 && (
        <details className="card p-0">
          <summary className="cursor-pointer px-5 py-4 font-medium text-zinc-100">Chat history ({messages.length} messages)</summary>
          <div className="max-h-[480px] space-y-3 overflow-y-auto border-t border-ink-700 p-5">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`max-w-[90%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-sm ${
                  m.role === 'user' ? 'ml-auto rounded-br-md bg-gold-400/90 text-ink-950' : 'rounded-bl-md border border-ink-700 bg-ink-850 text-zinc-300'
                }`}
              >
                {m.role === 'assistant' ? m.content.replace(/```mql5[\s\S]*?```/g, '[code shown above]') : m.content}
              </div>
            ))}
          </div>
        </details>
      )}

      {robot.mq5_code && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Install it in MetaTrader 5</h2>
          <InstallGuide />
        </section>
      )}
    </div>
  )
}
