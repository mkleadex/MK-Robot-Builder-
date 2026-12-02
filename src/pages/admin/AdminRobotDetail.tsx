import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { signedUrls } from '../../lib/images'
import type { ChatMessage, Robot } from '../../lib/types'
import { formatDate, mq5FileName } from '../../lib/download'
import CodeViewer from '../../components/CodeViewer'
import MessageContent from '../../components/MessageContent'
import { Alert, FullPageSpinner } from '../../components/ui'
import StatusBadge from '../dashboard/StatusBadge'
import { deleteRobot } from '../dashboard/robotActions'

interface Shot {
  id: string
  message_id: string | null
  storage_path: string
  mime_type: string
  size_bytes: number
  created_at: string
  url?: string
}

interface AiRequest {
  id: string
  kind: string
  cost: number
  status: string
  error: string | null
  created_at: string
}

/** Admin view of one robot: owner, full chat, screenshots, code, AI requests. */
export default function AdminRobotDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [robot, setRobot] = useState<Robot | null | undefined>(undefined)
  const [owner, setOwner] = useState<{ id: string; email: string | null; phone: string | null } | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [shots, setShots] = useState<Shot[]>([])
  const [requests, setRequests] = useState<AiRequest[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    ;(async () => {
      const [r, m, s, a] = await Promise.all([
        supabase.from('robots').select('*').eq('id', id).maybeSingle(),
        supabase.from('messages').select('id, robot_id, role, kind, content, created_at').eq('robot_id', id).order('created_at'),
        supabase.from('screenshots').select('id, message_id, storage_path, mime_type, size_bytes, created_at').eq('robot_id', id).order('created_at'),
        supabase.from('ai_requests').select('id, kind, cost, status, error, created_at').eq('robot_id', id).order('created_at', { ascending: false }),
      ])
      const rob = (r.data as Robot | null) ?? null
      setRobot(rob)
      if (!rob) return
      setMessages((m.data as ChatMessage[]) ?? [])
      setRequests((a.data as AiRequest[]) ?? [])
      const rows = (s.data as Shot[]) ?? []
      const urls = await signedUrls(rows.map((x) => x.storage_path))
      setShots(rows.map((x) => ({ ...x, url: urls[x.storage_path] })))
      const { data: o } = await supabase.from('profiles').select('id, email, phone').eq('id', rob.user_id).maybeSingle()
      setOwner(o)
    })()
  }, [id])

  if (robot === undefined) return <FullPageSpinner />
  if (robot === null) return <Alert>Robot not found.</Alert>

  const onDelete = async () => {
    if (!window.confirm(`Permanently delete "${robot.title}" with its chat, screenshots and code? This cannot be undone.`)) return
    const err = await deleteRobot(robot.id)
    if (err) setError(err)
    else navigate('/admin/robots')
  }

  return (
    <div className="space-y-6">
      <Link to="/admin/robots" className="text-sm text-zinc-400 hover:text-gold-300">← All robots</Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="truncate text-2xl font-bold">{robot.title}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-zinc-400">
            <StatusBadge status={robot.status} />
            <span>Created {formatDate(robot.created_at)}</span>
            {owner && (
              <span>
                by <Link to={`/admin/users/${owner.id}`} className="link">{owner.email}</Link>
                {owner.phone ? ` · ${owner.phone}` : ''}
              </span>
            )}
          </div>
        </div>
        <button onClick={onDelete} className="btn px-3 py-2 text-sm text-zinc-500 hover:text-red-300">Delete robot</button>
      </div>

      {error && <Alert>{error}</Alert>}

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        {/* Chat history */}
        <section className="min-w-0">
          <h3 className="mb-3 text-lg font-semibold">Chat & prompt history ({messages.length})</h3>
          <div className="card max-h-[720px] space-y-3 overflow-y-auto p-4">
            {messages.length === 0 && <p className="text-sm text-zinc-500">No messages.</p>}
            {messages.map((m) => (
              <div key={m.id} className={`rounded-xl border p-3 ${m.role === 'user' ? 'border-gold-400/30 bg-gold-400/5' : 'border-ink-700 bg-ink-850'}`}>
                <p className="mb-1.5 text-[11px] uppercase tracking-wider text-zinc-500">
                  {m.role === 'user' ? 'User' : 'AI'} · {m.kind} · {formatDate(m.created_at)}
                </p>
                {m.role === 'user' ? (
                  <p className="whitespace-pre-wrap break-words text-sm text-zinc-200">{m.content}</p>
                ) : (
                  <MessageContent text={m.content} />
                )}
              </div>
            ))}
          </div>
        </section>

        <div className="min-w-0 space-y-6">
          {/* Screenshots */}
          <section>
            <h3 className="mb-3 text-lg font-semibold">Screenshots ({shots.length})</h3>
            {shots.length === 0 ? (
              <div className="card p-5 text-sm text-zinc-500">No screenshots uploaded.</div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {shots.map((s) => (
                  <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" className="card overflow-hidden p-0 hover:border-gold-400/50">
                    {s.url ? <img src={s.url} alt="User screenshot" className="aspect-video w-full object-cover" /> : <div className="aspect-video bg-ink-800" />}
                    <p className="px-2 py-1.5 text-[11px] text-zinc-500">{(s.size_bytes / 1024).toFixed(0)} KB · {formatDate(s.created_at)}</p>
                  </a>
                ))}
              </div>
            )}
            <p className="mt-2 text-xs text-zinc-500">Links expire after 1 hour (private storage).</p>
          </section>

          {/* AI requests */}
          <section>
            <h3 className="mb-3 text-lg font-semibold">AI requests ({requests.length})</h3>
            <ul className="card divide-y divide-ink-700 text-sm">
              {requests.length === 0 && <li className="p-4 text-zinc-500">None.</li>}
              {requests.map((q) => (
                <li key={q.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div>
                    <p className="text-zinc-200">{q.kind} · {q.cost} cr</p>
                    <p className="text-xs text-zinc-500">{formatDate(q.created_at)}{q.error ? ` · ${q.error.slice(0, 60)}` : ''}</p>
                  </div>
                  <span className={`text-xs ${q.status === 'succeeded' ? 'text-emerald-300' : q.status === 'started' ? 'text-sky-300' : 'text-red-300'}`}>{q.status}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {/* Code */}
      <section>
        <h3 className="mb-3 text-lg font-semibold">Final .mq5 code</h3>
        {robot.mq5_code ? (
          <CodeViewer code={robot.mq5_code} fileName={mq5FileName(robot.file_name, robot.title)} />
        ) : (
          <div className="card p-6 text-sm text-zinc-500">No code generated yet.</div>
        )}
      </section>
    </div>
  )
}
