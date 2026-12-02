import { supabase } from './supabase'

// Talks to the "ai-builder" Edge Function. The AI key is only on the server.
const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-builder`
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string

export type AIEvent =
  | { type: 'start'; robot_id: string; request_id: string; cost: number; balance: number; part: number }
  | { type: 'thinking' }
  | { type: 'text'; text: string }
  | { type: 'replace'; text: string }
  | { type: 'paused'; request_id: string; message_id: string; part: number }
  | { type: 'done'; robot_id: string; has_code: boolean; file_name: string | null; balance: number; charged: number; truncated: boolean }
  | { type: 'error'; message: string; refunded?: boolean; balance?: number; code?: string }

export type AIRequest =
  | { mode: 'chat' | 'build'; robot_id: string; message: string; screenshot_ids?: string[] }
  | { mode: 'fix'; robot_id?: string; code?: string; errors: string }

export type AIStatus = 'ready' | 'not_configured' | 'unreachable'

/** Is the AI builder set up? (function deployed + API key saved) */
export async function getAIStatus(): Promise<AIStatus> {
  try {
    const res = await fetch(FN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: `Bearer ${ANON}` },
      body: JSON.stringify({ mode: 'status' }),
    })
    if (!res.ok) return 'unreachable'
    const data = await res.json()
    return data.configured ? 'ready' : 'not_configured'
  } catch {
    return 'unreachable'
  }
}

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession()
  return {
    'Content-Type': 'application/json',
    apikey: ANON,
    Authorization: `Bearer ${data.session?.access_token ?? ''}`,
  }
}

/** Reads "data: {...}" lines from a Server-Sent Events response. */
async function* readSSE(res: Response): AsyncGenerator<AIEvent> {
  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let idx: number
    while ((idx = buffer.indexOf('\n\n')) !== -1) {
      const chunk = buffer.slice(0, idx)
      buffer = buffer.slice(idx + 2)
      for (const line of chunk.split('\n')) {
        if (!line.startsWith('data: ')) continue // ": ping" keep-alives are ignored
        try {
          yield JSON.parse(line.slice(6)) as AIEvent
        } catch {
          /* ignore broken line */
        }
      }
    }
  }
}

/**
 * Sends a request and streams the reply. If the server pauses (time limit),
 * this automatically continues until the robot is finished.
 * Resolves with the final "done" or "error" event.
 */
export async function runAI(request: AIRequest, onEvent: (e: AIEvent) => void): Promise<AIEvent> {
  let body: Record<string, unknown> = request
  for (let guard = 0; guard < 8; guard++) {
    let res: Response
    try {
      res = await fetch(FN_URL, { method: 'POST', headers: await authHeaders(), body: JSON.stringify(body) })
    } catch {
      const e: AIEvent = { type: 'error', message: 'Cannot reach the AI builder. Check your internet connection and try again.' }
      onEvent(e)
      return e
    }

    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('text/event-stream')) {
      let message = 'AI builder not configured yet.'
      let code: string | undefined
      try {
        const data = await res.json()
        message = data.message ?? message
        code = data.error
      } catch {
        if (res.status !== 404) message = `The AI builder returned an error (${res.status}). Please try again.`
      }
      const e: AIEvent = { type: 'error', message, code }
      onEvent(e)
      return e
    }

    let last: AIEvent | null = null
    try {
      for await (const ev of readSSE(res)) {
        onEvent(ev)
        if (ev.type === 'done' || ev.type === 'error' || ev.type === 'paused') last = ev
      }
    } catch {
      /* connection dropped; handled below */
    }

    if (last?.type === 'paused') {
      body = { mode: 'continue', request_id: last.request_id, message_id: last.message_id, part: last.part }
      continue
    }
    if (last) return last
    const e: AIEvent = {
      type: 'error',
      message: 'The connection was lost. If your robot was being built, it may still finish: check "My Robots" in a minute. Unfinished builds are refunded automatically.',
    }
    onEvent(e)
    return e
  }
  const e: AIEvent = { type: 'error', message: 'This build took too long. Please try again.' }
  onEvent(e)
  return e
}
