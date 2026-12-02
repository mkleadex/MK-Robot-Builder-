import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { creditsLabel, usePublicSettings } from '../../lib/settings'
import { getAIStatus, runAI, type AIStatus } from '../../lib/aiBuilder'
import { checkImage, MAX_SCREENSHOTS, signedUrls, uploadScreenshot } from '../../lib/images'
import { mq5FileName } from '../../lib/download'
import type { ChatMessage, Robot } from '../../lib/types'
import CodeViewer from '../../components/CodeViewer'
import MessageContent from '../../components/MessageContent'
import { Alert, FullPageSpinner, Spinner } from '../../components/ui'
import StatusBadge from './StatusBadge'

interface Shot {
  id: string
  message_id: string | null
  storage_path: string
  url?: string
}

interface Pending {
  file: File
  preview: string
}

const EXAMPLES = [
  'Buy when the 20 EMA crosses above the 50 EMA on H1 and RSI(14) is above 50. Sell on the opposite cross. Risk 1% per trade.',
  'London breakout on GBPUSD M15: mark the Asian session high/low, buy a break above the high, sell a break below the low, one trade per day.',
  'Trade bounces from the 200 EMA on XAUUSD H4 with a bullish/bearish engulfing candle confirmation. Stop loss beyond the candle, TP 2x risk.',
]

export default function Builder() {
  const { id } = useParams<{ id?: string }>()
  const navigate = useNavigate()
  const { profile, refreshProfile } = useAuth()
  const { settings } = usePublicSettings()

  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null)
  const [robot, setRobot] = useState<Robot | null>(null)
  const [loading, setLoading] = useState(Boolean(id))
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [shots, setShots] = useState<Shot[]>([])
  const [pending, setPending] = useState<Pending[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [streamText, setStreamText] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const fileInput = useRef<HTMLInputElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const codeRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    getAIStatus().then(setAiStatus)
  }, [])

  // Load robot, chat and screenshots
  const load = useCallback(async (robotId: string) => {
    const [r, m, s] = await Promise.all([
      supabase.from('robots').select('*').eq('id', robotId).maybeSingle(),
      supabase.from('messages').select('id, robot_id, role, kind, content, created_at').eq('robot_id', robotId).order('created_at'),
      supabase.from('screenshots').select('id, message_id, storage_path').eq('robot_id', robotId).order('created_at'),
    ])
    if (!r.data) {
      setError('Robot not found.')
      setLoading(false)
      return
    }
    setRobot(r.data as Robot)
    setMessages((m.data as ChatMessage[]) ?? [])
    const rows = (s.data as Shot[]) ?? []
    const urls = await signedUrls(rows.map((x) => x.storage_path))
    setShots(rows.map((x) => ({ ...x, url: urls[x.storage_path] })))
    setLoading(false)
  }, [])

  useEffect(() => {
    if (id && id !== robot?.id) {
      setLoading(true)
      load(id)
    }
    if (!id) {
      setRobot(null)
      setMessages([])
      setShots([])
      setLoading(false)
    }
  }, [id, robot?.id, load])

  // Free the image previews when leaving the page
  const pendingRef = useRef<Pending[]>([])
  pendingRef.current = pending
  useEffect(() => () => pendingRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, streamText])

  const slotsLeft = MAX_SCREENSHOTS - shots.length - pending.length
  const blocked = profile?.status === 'blocked'
  const aiReady = aiStatus === 'ready'
  const credits = profile?.credits ?? 0
  const robotBusy = robot?.status === 'building' && !busy

  const addFiles = (list: FileList | null) => {
    if (!list) return
    setError(null)
    const next: Pending[] = []
    for (const f of Array.from(list)) {
      const err = checkImage(f)
      if (err) {
        setError(err)
        continue
      }
      if (next.length >= slotsLeft) {
        setError(`You can attach at most ${MAX_SCREENSHOTS} screenshots per robot.`)
        break
      }
      next.push({ file: f, preview: URL.createObjectURL(f) })
    }
    setPending((p) => [...p, ...next])
    if (fileInput.current) fileInput.current.value = ''
  }

  const removePending = (i: number) =>
    setPending((p) => {
      URL.revokeObjectURL(p[i].preview)
      return p.filter((_, j) => j !== i)
    })

  const send = async (mode: 'chat' | 'build') => {
    if (!profile || busy) return
    const text = input.trim() || (mode === 'build' && messages.length ? 'Build the robot now.' : '')
    if (!text) {
      setError('Describe your strategy first.')
      return
    }
    const cost = mode === 'build' ? settings.build_cost : settings.chat_cost
    if (credits < cost) {
      setError(`You need ${cost} credits for this but have ${credits}. Please buy credits first.`)
      return
    }
    setError(null)
    setNotice(null)
    setBusy(true)
    let current = robot

    try {
      // 1. Make sure the robot exists
      if (!current) {
        setStatus('Creating your robot…')
        const { data, error } = await supabase
          .from('robots')
          .insert({ title: text.replace(/\s+/g, ' ').slice(0, 60) || 'New robot' })
          .select('*')
          .single()
        if (error || !data) throw new Error(error?.message ?? 'Could not create the robot.')
        current = data as Robot
        setRobot(current)
        navigate(`/dashboard/build/${current.id}`, { replace: true })
      }

      // 2. Upload screenshots
      const ids: string[] = []
      if (pending.length) {
        setStatus(`Uploading ${pending.length} screenshot${pending.length > 1 ? 's' : ''}…`)
        for (const p of pending) ids.push(await uploadScreenshot(profile.id, current.id, p.file))
      }

      // 3. Show the message straight away
      const optimistic: ChatMessage = {
        id: `local-${Date.now()}`,
        robot_id: current.id,
        role: 'user',
        kind: mode,
        content: text,
        created_at: new Date().toISOString(),
      }
      setMessages((m) => [...m, optimistic])
      const localShots = pending.map((p, i) => ({ id: ids[i] ?? `p${i}`, message_id: optimistic.id, storage_path: '', url: p.preview }))
      setShots((s) => [...s, ...localShots])
      setPending([])
      setInput('')
      setStreamText('')
      setStatus(mode === 'build' ? 'Starting the build…' : 'Thinking…')

      // 4. Stream the AI reply
      const result = await runAI({ mode, robot_id: current.id, message: text, screenshot_ids: ids }, (ev) => {
        if (ev.type === 'thinking') setStatus(mode === 'build' ? 'Planning your robot…' : 'Thinking…')
        if (ev.type === 'text') {
          setStatus(mode === 'build' ? 'Writing your robot…' : 'Replying…')
          setStreamText((t) => (t ?? '') + ev.text)
        }
        if (ev.type === 'replace') setStreamText(ev.text)
        if (ev.type === 'paused') setStatus(`Still writing: continuing (part ${ev.part})…`)
      })

      if (result.type === 'done') {
        if (result.has_code) setNotice(`Your robot is ready! ${result.charged ? `${result.charged} credits used.` : ''} Scroll down to download it.`)
        else if (mode === 'build' && result.charged < cost) setNotice('The AI needs a bit more information before building. Only the chat price was charged.')
        if (result.truncated) setNotice('The reply was very long and may be cut off. If it does not compile, use "Fix an error".')
        if (result.has_code) setTimeout(() => codeRef.current?.scrollIntoView({ behavior: 'smooth' }), 300)
      } else if (result.type === 'error') {
        setError(result.message)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.')
    } finally {
      setStreamText(null)
      setStatus(null)
      setBusy(false)
      refreshProfile()
      if (current) await load(current.id)
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      if (!disabled) send('chat')
    }
  }

  const shotsByMessage = useMemo(() => {
    const map = new Map<string, Shot[]>()
    for (const s of shots) if (s.message_id) map.set(s.message_id, [...(map.get(s.message_id) ?? []), s])
    return map
  }, [shots])

  if (loading) return <FullPageSpinner />

  const disabled = busy || blocked || !aiReady || robotBusy

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold">{robot ? robot.title : 'New Robot'}</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Chat: {creditsLabel(settings.chat_cost)} · Build robot: {creditsLabel(settings.build_cost)} · up to {MAX_SCREENSHOTS} screenshots
          </p>
        </div>
        <div className="flex items-center gap-3">
          {robot && <StatusBadge status={busy ? 'building' : robot.status} />}
          {robot && (
            <Link to="/dashboard/build" className="btn-ghost px-3 py-1.5 text-xs">
              + New robot
            </Link>
          )}
        </div>
      </div>

      {aiStatus !== null && !aiReady && (
        <Alert kind="info">
          <strong>AI builder not configured yet.</strong> The admin still needs to connect the AI service. You can look around,
          but building is switched off for now.
        </Alert>
      )}
      {robotBusy && (
        <Alert kind="info">This robot is still being built in another tab or window. Refresh this page in a minute to see the result.</Alert>
      )}

      {/* Chat */}
      <div className="card flex min-h-[380px] flex-col">
        <div className="flex-1 space-y-4 p-4 sm:p-6">
          {messages.length === 0 && streamText === null && (
            <div className="mx-auto max-w-xl py-6 text-center">
              <p className="font-display text-lg font-semibold text-zinc-100">Describe your trading strategy</p>
              <p className="mt-2 text-sm text-zinc-400">
                Include the symbol, timeframe, entry and exit rules, and how much to risk. You can also attach chart screenshots.
                The AI will ask if anything is unclear.
              </p>
              <div className="mt-5 space-y-2 text-left">
                {EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    onClick={() => setInput(ex)}
                    className="w-full rounded-xl border border-ink-700 bg-ink-850 px-4 py-3 text-left text-sm text-zinc-300 transition hover:border-gold-400/50"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[92%] rounded-2xl px-4 py-3 sm:max-w-[80%] ${
                  m.role === 'user' ? 'rounded-br-md bg-gold-400 text-ink-950' : 'rounded-bl-md border border-ink-700 bg-ink-850 text-zinc-200'
                }`}
              >
                {m.role === 'user' && m.kind === 'build' && (
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-800/80">Build robot</p>
                )}
                {m.role === 'user' ? <p className="whitespace-pre-wrap break-words text-sm">{m.content}</p> : <MessageContent text={m.content} />}
                {(shotsByMessage.get(m.id) ?? []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {shotsByMessage.get(m.id)!.map((s) =>
                      s.url ? (
                        <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer">
                          <img src={s.url} alt="Chart screenshot" className="h-20 w-28 rounded-lg border border-ink-950/20 object-cover" />
                        </a>
                      ) : null,
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}

          {streamText !== null && (
            <div className="flex justify-start">
              <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-gold-400/30 bg-ink-850 px-4 py-3 text-zinc-200 sm:max-w-[80%]">
                {streamText ? <MessageContent text={streamText} streaming /> : null}
                {status && (
                  <p className="mt-1 flex items-center gap-2 text-xs text-gold-300">
                    <Spinner className="h-3.5 w-3.5" /> {status}
                  </p>
                )}
              </div>
            </div>
          )}
          {busy && streamText === null && status && (
            <p className="flex items-center gap-2 text-xs text-gold-300">
              <Spinner className="h-3.5 w-3.5" /> {status}
            </p>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Composer */}
        <div className="border-t border-ink-700 p-3 sm:p-4">
          {error && <div className="mb-3"><Alert>{error}</Alert></div>}
          {notice && <div className="mb-3"><Alert kind="success">{notice}</Alert></div>}

          {pending.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-2">
              {pending.map((p, i) => (
                <div key={p.preview} className="relative">
                  <img src={p.preview} alt={p.file.name} className="h-16 w-24 rounded-lg border border-ink-600 object-cover" />
                  <button
                    onClick={() => removePending(i)}
                    className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-ink-700 text-xs text-zinc-200 hover:bg-red-500"
                    aria-label={`Remove ${p.file.name}`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <textarea
            className="input min-h-[96px] resize-y"
            placeholder={messages.length ? 'Reply to the AI, or describe a change…' : 'Describe your strategy here…'}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            disabled={busy || blocked}
            maxLength={20000}
            aria-label="Message"
          />

          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <input
                ref={fileInput}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                className="hidden"
                onChange={(e) => addFiles(e.target.files)}
              />
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                disabled={busy || slotsLeft <= 0}
                className="btn-ghost px-3 py-2 text-xs"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="M21 12.5l-8.5 8.5a5 5 0 01-7-7L14 5.5a3.5 3.5 0 015 5L10.5 19a2 2 0 01-3-3L15 8.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Add screenshot
              </button>
              <span className="text-xs text-zinc-500">{Math.max(0, slotsLeft)} of {MAX_SCREENSHOTS} left · PNG/JPG/WEBP, max 5 MB</span>
            </div>
            <div className="flex gap-2">
              <button onClick={() => send('chat')} disabled={disabled} className="btn-ghost flex-1 sm:flex-none">
                Send <span className="text-xs text-zinc-500">({creditsLabel(settings.chat_cost)})</span>
              </button>
              <button onClick={() => send('build')} disabled={disabled} className="btn-gold flex-1 sm:flex-none">
                {busy ? <Spinner className="h-4 w-4" /> : null} Build robot <span className="text-xs opacity-70">({creditsLabel(settings.build_cost)})</span>
              </button>
            </div>
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            Press Enter to send, Shift+Enter for a new line. “Send” chats with the AI; “Build robot” writes the code.
            If the AI needs more details first, only the chat price is charged.
          </p>
        </div>
      </div>

      {/* The finished robot */}
      {robot?.mq5_code && (
        <section ref={codeRef} className="space-y-3 scroll-mt-24">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Your robot</h2>
            <div className="flex gap-2 text-sm">
              <Link to="/dashboard/guide" className="link">How to install</Link>
              <span className="text-zinc-600">·</span>
              <Link to={`/dashboard/fix?robot=${robot.id}`} className="link">Got compile errors?</Link>
            </div>
          </div>
          <CodeViewer code={robot.mq5_code} fileName={mq5FileName(robot.file_name, robot.title)} />
          <Alert>Trading is risky and no profit is guaranteed. Always test this robot in the Strategy Tester and on a demo account first.</Alert>
        </section>
      )}
    </div>
  )
}
