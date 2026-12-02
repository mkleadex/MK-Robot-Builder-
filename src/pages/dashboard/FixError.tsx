import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { creditsLabel, usePublicSettings } from '../../lib/settings'
import { getAIStatus, runAI, type AIStatus } from '../../lib/aiBuilder'
import { mq5FileName } from '../../lib/download'
import type { Robot } from '../../lib/types'
import CodeViewer from '../../components/CodeViewer'
import MessageContent from '../../components/MessageContent'
import { Alert, Spinner } from '../../components/ui'

type Source = 'robot' | 'paste'

export default function FixError() {
  const [params] = useSearchParams()
  const { profile, refreshProfile } = useAuth()
  const { settings } = usePublicSettings()

  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null)
  const [robots, setRobots] = useState<Robot[]>([])
  const [source, setSource] = useState<Source>('robot')
  const [robotId, setRobotId] = useState(params.get('robot') ?? '')
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [reply, setReply] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fixed, setFixed] = useState<Robot | null>(null)

  const userId = profile?.id
  useEffect(() => {
    getAIStatus().then(setAiStatus)
    if (!userId) return
    supabase
      .from('robots')
      .select('id, user_id, title, status, file_name, created_at, updated_at')
      .eq('user_id', userId)
      .not('mq5_code', 'is', null)
      .order('updated_at', { ascending: false })
      .then(({ data }) => {
        const list = (data as Robot[]) ?? []
        setRobots(list)
        if (!list.length) setSource('paste')
      })
  }, [userId])

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setFixed(null)
    if (errors.trim().length < 3) return setError('Paste the error messages from MetaEditor (the "Errors" tab at the bottom).')
    if (source === 'robot' && !robotId) return setError('Choose which robot has the errors.')
    if (source === 'paste' && code.trim().length < 30) return setError('Paste your full .mq5 code.')
    if ((profile?.credits ?? 0) < settings.fix_cost) return setError(`You need ${settings.fix_cost} credits for a fix. Please buy credits first.`)

    setBusy(true)
    setReply('')
    setStatus('Reading your errors…')
    const result = await runAI(
      source === 'robot' ? { mode: 'fix', robot_id: robotId, errors } : { mode: 'fix', code, errors },
      (ev) => {
        if (ev.type === 'thinking') setStatus('Finding the cause of each error…')
        if (ev.type === 'text') {
          setStatus('Writing the corrected file…')
          setReply((t) => (t ?? '') + ev.text)
        }
        if (ev.type === 'replace') setReply(ev.text)
        if (ev.type === 'paused') setStatus(`Still writing: continuing (part ${ev.part})…`)
      },
    )
    setBusy(false)
    setStatus(null)
    refreshProfile()

    if (result.type === 'error') {
      setError(result.message)
      setReply(null)
      return
    }
    if (result.type === 'done') {
      const { data } = await supabase.from('robots').select('*').eq('id', result.robot_id).single()
      if (result.has_code && data) {
        setFixed(data as Robot)
        setErrors('')
        setCode('')
      } else {
        setError('The AI could not produce a corrected file. Only the chat price was charged. Try adding more detail.')
      }
    }
  }

  const disabled = busy || aiStatus !== 'ready' || profile?.status === 'blocked'

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Fix an error</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Compiled your robot in MetaEditor (F7) and got errors? Paste them here and get a corrected file. {creditsLabel(settings.fix_cost)} per fix.
        </p>
      </div>

      {aiStatus !== null && aiStatus !== 'ready' && (
        <Alert kind="info"><strong>AI builder not configured yet.</strong> The error fixer will work once the admin connects the AI service.</Alert>
      )}

      <form onSubmit={onSubmit} className="card space-y-5 p-5 sm:p-6">
        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-medium text-zinc-200">1. Which code has the errors?</legend>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setSource('robot')} disabled={!robots.length}
              className={`rounded-xl border px-4 py-2 text-sm transition ${source === 'robot' ? 'border-gold-400 bg-gold-400/10 text-gold-300' : 'border-ink-600 text-zinc-400 hover:text-zinc-100'} disabled:opacity-40`}>
              One of my robots
            </button>
            <button type="button" onClick={() => setSource('paste')}
              className={`rounded-xl border px-4 py-2 text-sm transition ${source === 'paste' ? 'border-gold-400 bg-gold-400/10 text-gold-300' : 'border-ink-600 text-zinc-400 hover:text-zinc-100'}`}>
              Paste code myself
            </button>
          </div>
          {source === 'robot' ? (
            <select className="input" value={robotId} onChange={(e) => setRobotId(e.target.value)} aria-label="Robot">
              <option value="">Choose a robot…</option>
              {robots.map((r) => (
                <option key={r.id} value={r.id}>{r.title}{r.file_name ? ` (${r.file_name})` : ''}</option>
              ))}
            </select>
          ) : (
            <textarea className="input min-h-[180px] font-mono text-xs" placeholder="Paste the full contents of your .mq5 file here…"
              value={code} onChange={(e) => setCode(e.target.value)} maxLength={300000} aria-label="Robot code" />
          )}
        </fieldset>

        <div className="space-y-2">
          <label htmlFor="errors" className="block text-sm font-medium text-zinc-200">2. Paste the errors from MetaEditor</label>
          <textarea id="errors" className="input min-h-[140px] font-mono text-xs"
            placeholder={"e.g.\n'InpLots' - undeclared identifier\tMyRobot.mq5\t120\t15\n'OrderSend' - wrong parameters count\tMyRobot.mq5\t210\t9"}
            value={errors} onChange={(e) => setErrors(e.target.value)} maxLength={20000} />
          <p className="text-xs text-zinc-500">Tip: in MetaEditor, click the "Errors" tab at the bottom, select all lines (Ctrl+A), copy (Ctrl+C) and paste here.</p>
        </div>

        {error && <Alert>{error}</Alert>}

        <button type="submit" className="btn-gold w-full sm:w-auto" disabled={disabled}>
          {busy && <Spinner className="h-4 w-4" />} Fix my robot ({creditsLabel(settings.fix_cost)})
        </button>
      </form>

      {reply !== null && !fixed && (
        <div className="card p-5">
          {reply && <MessageContent text={reply} streaming={busy} />}
          {status && <p className="mt-2 flex items-center gap-2 text-xs text-gold-300"><Spinner className="h-3.5 w-3.5" /> {status}</p>}
        </div>
      )}

      {fixed?.mq5_code && (
        <section className="space-y-3">
          <Alert kind="success">Fixed! Download the new file, replace the old one in MQL5 → Experts, and compile again with F7.</Alert>
          {reply && (
            <div className="card p-5">
              <MessageContent text={reply.replace(/```[\s\S]*?```/g, '')} />
            </div>
          )}
          <CodeViewer code={fixed.mq5_code} fileName={mq5FileName(fixed.file_name, fixed.title)} />
          <p className="text-sm text-zinc-400">
            Saved to <Link to={`/dashboard/robots/${fixed.id}`} className="link">{fixed.title}</Link> in My Robots.
          </p>
        </section>
      )}
    </div>
  )
}
