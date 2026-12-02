import { useEffect, useState, type FormEvent } from 'react'
import { formatDate } from '../../lib/download'
import { Alert, Field, FullPageSpinner, Spinner } from '../../components/ui'
import { useAppSettings } from './useAppSettings'

const MODEL_SUGGESTIONS = ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-fable-5-2']

interface Form {
  build_cost: string
  fix_cost: string
  chat_cost: string
  starting_credits: string
  rate_limit_per_hour: string
  ai_model: string
  system_prompt: string
}

export default function Settings() {
  const { settings, error, save } = useAppSettings()
  const [form, setForm] = useState<Form | null>(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)

  useEffect(() => {
    if (settings)
      setForm({
        build_cost: String(settings.build_cost),
        fix_cost: String(settings.fix_cost),
        chat_cost: String(settings.chat_cost),
        starting_credits: String(settings.starting_credits),
        rate_limit_per_hour: String(settings.rate_limit_per_hour),
        ai_model: settings.ai_model,
        system_prompt: settings.system_prompt,
      })
  }, [settings])

  if (error) return <Alert>{error}</Alert>
  if (!settings || !form) return <FullPageSpinner />

  const set = (k: keyof Form, v: string) => setForm({ ...form, [k]: v })
  const int = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setMsg(null)
    const nums = {
      build_cost: int(form.build_cost),
      fix_cost: int(form.fix_cost),
      chat_cost: int(form.chat_cost),
      starting_credits: int(form.starting_credits),
      rate_limit_per_hour: int(form.rate_limit_per_hour),
    }
    if (Object.values(nums).some((n) => Number.isNaN(n))) return setMsg({ kind: 'error', text: 'Costs and limits must be whole numbers (0 or more).' })
    if (nums.rate_limit_per_hour < 1) return setMsg({ kind: 'error', text: 'The rate limit must be at least 1.' })
    const model = form.ai_model.trim()
    if (!/^[a-z0-9][a-z0-9.\-_]{2,99}$/i.test(model)) return setMsg({ kind: 'error', text: 'Enter a valid model name, e.g. claude-sonnet-5-5.' })
    if (form.system_prompt.trim().length < 50) return setMsg({ kind: 'error', text: 'The system prompt looks too short.' })

    setSaving(true)
    const err = await save({ ...nums, ai_model: model, system_prompt: form.system_prompt })
    setSaving(false)
    setMsg(err ? { kind: 'error', text: err } : { kind: 'success', text: 'Settings saved. They apply to the next AI request.' })
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <h2 className="text-lg font-semibold">Settings</h2>
        <p className="text-xs text-zinc-500">Last saved {formatDate(settings.updated_at)}</p>
      </div>

      <section className="card space-y-4 p-5">
        <h3 className="font-semibold">Credits</h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Cost per robot build" name="build_cost" type="number" min={0} value={form.build_cost} onChange={(e) => set('build_cost', e.target.value)} />
          <Field label="Cost per error fix" name="fix_cost" type="number" min={0} value={form.fix_cost} onChange={(e) => set('fix_cost', e.target.value)} />
          <Field label="Cost per chat message (no code)" name="chat_cost" type="number" min={0} value={form.chat_cost} onChange={(e) => set('chat_cost', e.target.value)} hint="0 = free" />
          <Field label="Free credits for new users" name="starting_credits" type="number" min={0} value={form.starting_credits} onChange={(e) => set('starting_credits', e.target.value)} hint="Given once, at sign-up" />
          <Field label="Max AI requests per user per hour" name="rate_limit_per_hour" type="number" min={1} value={form.rate_limit_per_hour} onChange={(e) => set('rate_limit_per_hour', e.target.value)} />
        </div>
      </section>

      <section className="card space-y-4 p-5">
        <h3 className="font-semibold">AI</h3>
        <div className="max-w-md">
          <Field label="AI model name" name="ai_model" list="model-suggestions" value={form.ai_model} onChange={(e) => set('ai_model', e.target.value)}
            hint="Default: claude-sonnet-5-5. A wrong name makes every build fail (credits are refunded)." />
          <datalist id="model-suggestions">
            {MODEL_SUGGESTIONS.map((m) => <option key={m} value={m} />)}
          </datalist>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="system_prompt" className="block text-sm font-medium text-zinc-200">AI system prompt (the AI's instructions)</label>
          <textarea id="system_prompt" className="input min-h-[420px] font-mono text-xs leading-relaxed" value={form.system_prompt}
            onChange={(e) => set('system_prompt', e.target.value)} maxLength={60000} spellCheck={false} />
          <p className="text-xs text-zinc-500">
            {form.system_prompt.length.toLocaleString()} / 60,000 characters. The original version is in
            <code className="mx-1 text-gold-300">supabase/migrations/20261202000004_default_settings.sql</code>
            if you ever want to restore it.
          </p>
        </div>
      </section>

      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <div className="sticky bottom-4 flex justify-end">
        <button className="btn-gold shadow-lg shadow-black/40" disabled={saving}>{saving && <Spinner className="h-4 w-4" />} Save settings</button>
      </div>
    </form>
  )
}
