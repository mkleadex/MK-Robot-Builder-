// =====================================================================
// MK Robot Builder - "ai-builder" Edge Function
//
// The ONLY place that talks to the Claude API. The API key lives in the
// Supabase secret ANTHROPIC_API_KEY and never reaches the browser.
//
// Request (POST, JSON, with the user's login token):
//   { mode: "status" }                                   -> { configured }
//   { mode: "chat" | "build", robot_id, message, screenshot_ids? }
//   { mode: "fix", robot_id? , code?, errors }
//   { mode: "continue", request_id, message_id }         (automatic, see below)
//
// Reply: a stream of Server-Sent Events (data: {...}\n\n):
//   start | thinking | text | replace | paused | done | error
//
// Supabase's free plan stops a function after 150 seconds. Long robots can
// take longer, so after AI_TIME_LIMIT_SECONDS (default 120) we save what was
// written, send "paused", and the browser calls again with mode "continue".
// The parts are joined into one reply. Credits are charged once.
// =====================================================================

import Anthropic from 'npm:@anthropic-ai/sdk@1.10.0'
import { createClient } from 'npm:@supabase/supabase-js@2.119.0'
import { encodeBase64 } from 'jsr:@std/encoding@1/base64'
import {
  extractFileName,
  extractMq5,
  joinContinuation,
  lastLines,
  stripCodeBlocks,
  titleFromFileName,
  visibleChatText,
} from './lib.ts'

// ---------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (keys) {
    try {
      return JSON.parse(keys).default
    } catch { /* fall through */ }
  }
  throw new Error('Missing Supabase service key')
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
})

const TIME_LIMIT_MS = (Number(Deno.env.get('AI_TIME_LIMIT_SECONDS')) || 120) * 1000
const MAX_CHAIN_MS = 12 * 60 * 1000 // a build may continue for at most 12 minutes in total
const MAX_PARTS = 6
const MAX_HISTORY = 40

// Models that accept the "effort" setting and server-side refusal fallbacks.
const EFFORT_MODELS = /^claude-(fable|mythos|opus|sonnet|haiku)-(5|4-[6-9])/
const FALLBACK_MODELS = new Set(['claude-fable-5-2', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5'])

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Mode = 'chat' | 'build' | 'fix'

class UserError extends Error {
  constructor(public code: string, message: string, public status = 400) {
    super(message)
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}

// ---------------------------------------------------------------------
// Database helpers
// ---------------------------------------------------------------------
interface Robot {
  id: string
  user_id: string
  title: string
  status: string
  file_name: string | null
  mq5_code: string | null
  updated_at: string
}

interface Msg {
  id: string
  role: 'user' | 'assistant'
  kind: Mode
  content: string
  created_at: string
}

interface Settings {
  ai_model: string
  system_prompt: string
}

async function loadSettings(): Promise<Settings> {
  const { data, error } = await admin.from('app_settings').select('ai_model, system_prompt').eq('id', true).single()
  if (error || !data) throw new Error('Could not load settings: ' + error?.message)
  return {
    ai_model: (data.ai_model || 'claude-sonnet-5-5').trim(),
    system_prompt: data.system_prompt?.trim() || 'You are an expert MQL5 developer who builds MetaTrader 5 Expert Advisors.',
  }
}

async function loadRobot(robotId: string, userId: string): Promise<Robot> {
  if (!UUID.test(robotId)) throw new UserError('ROBOT_NOT_FOUND', 'Robot not found.', 404)
  const { data } = await admin
    .from('robots')
    .select('id, user_id, title, status, file_name, mq5_code, updated_at')
    .eq('id', robotId)
    .eq('user_id', userId)
    .maybeSingle()
  if (!data) throw new UserError('ROBOT_NOT_FOUND', 'Robot not found.', 404)
  return data as Robot
}

function assertNotBusy(robot: Robot) {
  const fresh = Date.now() - new Date(robot.updated_at).getTime() < 15 * 60 * 1000
  if (robot.status === 'building' && fresh) {
    throw new UserError('ROBOT_BUSY', 'This robot is still being built. Please wait for it to finish.', 409)
  }
}

const START_ERRORS: Record<string, [number, string]> = {
  INSUFFICIENT_CREDITS: [402, "You don't have enough credits for this. Please buy more credits."],
  RATE_LIMITED: [429, "You've reached the hourly limit of AI requests. Please wait a while and try again."],
  ACCOUNT_BLOCKED: [403, 'Your account is blocked. Please contact the admin.'],
  ROBOT_NOT_FOUND: [404, 'Robot not found.'],
  PROFILE_NOT_FOUND: [403, 'Your profile was not found. Please log out and in again.'],
}

/** Checks rules + deducts credits in ONE database transaction. */
async function startRequest(userId: string, kind: Mode, robotId: string) {
  const { data, error } = await admin.rpc('start_ai_request', { p_user_id: userId, p_kind: kind, p_robot_id: robotId })
  if (error) {
    const code = Object.keys(START_ERRORS).find((k) => error.message.includes(k))
    if (code) throw new UserError(code, START_ERRORS[code][1], START_ERRORS[code][0])
    throw new Error('start_ai_request failed: ' + error.message)
  }
  return data as { request_id: string; cost: number; balance: number }
}

/** Marks the request finished. success=false refunds the credits automatically. */
async function finishRequest(requestId: string, success: boolean, error?: string, finalKind?: Mode) {
  const { data, error: rpcError } = await admin.rpc('finish_ai_request', {
    p_request_id: requestId,
    p_success: success,
    p_error: error ?? null,
    p_final_kind: finalKind ?? null,
  })
  if (rpcError) console.error('finish_ai_request failed', rpcError.message)
  return (data ?? {}) as { status?: string; balance?: number }
}

// ---------------------------------------------------------------------
// Building the conversation we send to Claude
// ---------------------------------------------------------------------
type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } }
type ApiMessage = { role: 'user' | 'assistant'; content: string | ContentBlock[] }

const CHAT_RULE =
  '[CHAT MODE] Reply in plain text only. Do NOT write any code in this reply. Ask your clarifying questions or discuss the strategy. ' +
  'When the strategy is clear enough, briefly summarise it and tell the user to press the "Build robot" button.'

function buildRule(hasCode: boolean): string {
  return (
    '[BUILD MODE] The user pressed "Build robot". Write the complete Expert Advisor now, following all of your rules. ' +
    'If some details are still missing, choose sensible defaults and list them as assumptions after the code.' +
    (hasCode ? ' Apply the requested changes to the current robot code below and return the COMPLETE new file.' : '')
  )
}

const FIX_RULE =
  '[FIX MODE] The user compiled the robot in MetaEditor and got the errors below. Find the cause of every error and return the FULL corrected file ' +
  'in ONE ```mql5 block, with the "Suggested file name:" line before it, followed by a short list of what you changed.'

async function loadImages(robotId: string): Promise<Map<string, ContentBlock[]>> {
  const { data } = await admin.from('screenshots').select('id, message_id, storage_path, mime_type').eq('robot_id', robotId).order('created_at')
  const byMessage = new Map<string, ContentBlock[]>()
  for (const s of data ?? []) {
    if (!s.message_id) continue
    const { data: blob, error } = await admin.storage.from('screenshots').download(s.storage_path)
    if (error || !blob) {
      console.error('screenshot download failed', s.storage_path, error?.message)
      continue
    }
    const b64 = encodeBase64(new Uint8Array(await blob.arrayBuffer()))
    const list = byMessage.get(s.message_id) ?? []
    list.push({ type: 'image', source: { type: 'base64', media_type: s.mime_type, data: b64 } })
    byMessage.set(s.message_id, list)
  }
  return byMessage
}

/** History for chat/build: old code blocks removed, images attached, current code + mode rule added to the last user message. */
async function buildChatHistory(robot: Robot, history: Msg[], mode: 'chat' | 'build'): Promise<ApiMessage[]> {
  const images = await loadImages(robot.id)
  const recent = history.slice(-MAX_HISTORY)
  const out: ApiMessage[] = []
  for (const m of recent) {
    if (m.role === 'assistant') {
      if (out.length === 0) continue // first message must be from the user
      out.push({ role: 'assistant', content: stripCodeBlocks(m.content) || '(empty)' })
    } else {
      const blocks: ContentBlock[] = [...(images.get(m.id) ?? []), { type: 'text', text: m.content }]
      out.push({ role: 'user', content: blocks })
    }
  }
  // Add instructions to the LAST user message
  const lastUser = [...out].reverse().find((m) => m.role === 'user')
  if (lastUser && Array.isArray(lastUser.content)) {
    let extra = mode === 'build' ? buildRule(Boolean(robot.mq5_code)) : CHAT_RULE
    if (robot.mq5_code) extra += '\n\nCURRENT ROBOT CODE (latest version):\n```mql5\n' + robot.mq5_code + '\n```'
    lastUser.content.push({ type: 'text', text: extra })
  }
  return out
}

function buildFixMessages(robot: Robot, userText: string): ApiMessage[] {
  let text = FIX_RULE + '\n\n'
  if (robot.mq5_code) text += 'ROBOT CODE:\n```mql5\n' + robot.mq5_code + '\n```\n\n'
  text += userText
  return [{ role: 'user', content: [{ type: 'text', text }] }]
}

// ---------------------------------------------------------------------
// Preparing a job (all checks happen here, before anything streams)
// ---------------------------------------------------------------------
interface Job {
  userId: string
  robot: Robot
  mode: Mode
  requestId: string
  requestCreatedAt: number
  cost: number
  balance: number
  apiMessages: ApiMessage[]
  partial: string // text already written in earlier parts ("" for a new request)
  messageId: string | null // the saved assistant message for earlier parts
  part: number
  previousStatus: string
  settings: Settings
}

async function prepareNew(body: Record<string, unknown>, userId: string): Promise<Job> {
  const mode = body.mode as Mode
  const settings = await loadSettings()
  let robot: Robot
  let userText: string

  if (mode === 'fix') {
    const errors = String(body.errors ?? '').trim()
    if (errors.length < 3) throw new UserError('BAD_INPUT', 'Paste the error messages from MetaEditor.')
    if (errors.length > 20000) throw new UserError('BAD_INPUT', 'The error text is too long (max 20,000 characters).')
    if (body.robot_id) {
      robot = await loadRobot(String(body.robot_id), userId)
      if (!robot.mq5_code) throw new UserError('BAD_INPUT', 'That robot has no code yet.')
      userText = 'METAEDITOR COMPILE ERRORS:\n```\n' + errors + '\n```'
    } else {
      const code = String(body.code ?? '').trim()
      if (code.length < 30) throw new UserError('BAD_INPUT', 'Paste your robot code or choose one of your robots.')
      if (code.length > 300000) throw new UserError('BAD_INPUT', 'The code is too long (max 300,000 characters).')
      const { data, error } = await admin
        .from('robots')
        .insert({ user_id: userId, title: 'Fixed robot', status: 'draft' })
        .select('id, user_id, title, status, file_name, mq5_code, updated_at')
        .single()
      if (error || !data) throw new Error('Could not create robot: ' + error?.message)
      robot = data as Robot
      userText = 'ROBOT CODE:\n```mql5\n' + code + '\n```\n\nMETAEDITOR COMPILE ERRORS:\n```\n' + errors + '\n```'
    }
  } else {
    userText = String(body.message ?? '').trim()
    if (!userText) throw new UserError('BAD_INPUT', 'Type a message first.')
    if (userText.length > 20000) throw new UserError('BAD_INPUT', 'Your message is too long (max 20,000 characters).')
    robot = await loadRobot(String(body.robot_id ?? ''), userId)
  }
  assertNotBusy(robot)

  // Screenshots sent with this message (already uploaded by the browser)
  const shotIds = Array.isArray(body.screenshot_ids) ? (body.screenshot_ids as unknown[]).map(String) : []
  if (shotIds.length > 5 || shotIds.some((id) => !UUID.test(id))) throw new UserError('BAD_INPUT', 'Invalid screenshots.')
  if (shotIds.length && mode !== 'fix') {
    const { data } = await admin.from('screenshots').select('id').in('id', shotIds).eq('robot_id', robot.id).eq('user_id', userId).is('message_id', null)
    if ((data ?? []).length !== shotIds.length) throw new UserError('BAD_INPUT', 'Some screenshots could not be found. Please upload them again.')
  }

  // Credits + rate limit + blocked check (one transaction)
  const started = await startRequest(userId, mode, robot.id)

  try {
    const { data: saved, error } = await admin
      .from('messages')
      .insert({ robot_id: robot.id, user_id: userId, role: 'user', kind: mode, content: userText })
      .select('id')
      .single()
    if (error || !saved) throw new Error('Could not save message: ' + error?.message)
    if (shotIds.length && mode !== 'fix') await admin.from('screenshots').update({ message_id: saved.id }).in('id', shotIds)

    const previousStatus = robot.status === 'building' ? (robot.mq5_code ? 'ready' : 'draft') : robot.status
    await admin.from('robots').update({ status: 'building' }).eq('id', robot.id)

    let apiMessages: ApiMessage[]
    if (mode === 'fix') {
      apiMessages = buildFixMessages(robot, userText)
    } else {
      const { data: history } = await admin.from('messages').select('id, role, kind, content, created_at').eq('robot_id', robot.id).order('created_at')
      apiMessages = await buildChatHistory(robot, (history ?? []) as Msg[], mode)
    }

    return {
      userId,
      robot,
      mode,
      requestId: started.request_id,
      requestCreatedAt: Date.now(),
      cost: started.cost,
      balance: started.balance,
      apiMessages,
      partial: '',
      messageId: null,
      part: 1,
      previousStatus,
      settings,
    }
  } catch (e) {
    await finishRequest(started.request_id, false, String(e))
    throw e
  }
}

async function prepareContinue(body: Record<string, unknown>, userId: string): Promise<Job> {
  const requestId = String(body.request_id ?? '')
  const messageId = String(body.message_id ?? '')
  if (!UUID.test(requestId) || !UUID.test(messageId)) throw new UserError('BAD_INPUT', 'Invalid continue request.')

  const { data: req } = await admin.from('ai_requests').select('id, user_id, robot_id, kind, cost, status, created_at').eq('id', requestId).maybeSingle()
  if (!req || req.user_id !== userId || !req.robot_id) throw new UserError('NOT_FOUND', 'Request not found.', 404)
  if (req.status !== 'started') throw new UserError('EXPIRED', 'This build already finished. Refresh the page to see the result.', 410)
  const createdAt = new Date(req.created_at).getTime()
  if (Date.now() - createdAt > MAX_CHAIN_MS) {
    await finishRequest(req.id, false, 'continuation chain too long')
    throw new UserError('EXPIRED', 'This build took too long and was stopped. Your credits were refunded.', 410)
  }

  const { data: profile } = await admin.from('profiles').select('status').eq('id', userId).single()
  if (profile?.status !== 'active') {
    await finishRequest(req.id, false, 'account blocked')
    throw new UserError('ACCOUNT_BLOCKED', START_ERRORS.ACCOUNT_BLOCKED[1], 403)
  }

  const robot = await loadRobot(req.robot_id, userId)
  const { data: rows } = await admin.from('messages').select('id, role, kind, content, created_at').eq('robot_id', robot.id).order('created_at')
  const history = (rows ?? []) as Msg[]
  const partialMsg = history.find((m) => m.id === messageId && m.role === 'assistant')
  if (!partialMsg) throw new UserError('NOT_FOUND', 'Saved progress not found.', 404)
  const before = history.filter((m) => m.id !== messageId && m.created_at <= partialMsg.created_at)
  const part = Number(body.part) || 2
  if (part > MAX_PARTS) {
    await finishRequest(req.id, false, 'too many parts')
    throw new UserError('EXPIRED', 'This build took too long and was stopped. Your credits were refunded.', 410)
  }

  const mode = req.kind as Mode
  const settings = await loadSettings()
  let apiMessages: ApiMessage[]
  if (mode === 'fix') {
    const lastUser = [...before].reverse().find((m) => m.role === 'user')
    apiMessages = buildFixMessages(robot, lastUser?.content ?? '')
  } else {
    apiMessages = await buildChatHistory(robot, before, mode)
  }
  const partial = partialMsg.content
  if (partial.trim()) {
    apiMessages.push({ role: 'assistant', content: partial })
    apiMessages.push({
      role: 'user',
      content:
        'Your previous reply was cut off by a time limit. Continue EXACTLY where it stopped: do not repeat anything already written, ' +
        'do not add an introduction, and do not start a new code block. These were the last lines you wrote:\n' +
        lastLines(partial, 3),
    })
  }

  return {
    userId,
    robot,
    mode,
    requestId: req.id,
    requestCreatedAt: createdAt,
    cost: req.cost,
    balance: 0,
    apiMessages,
    partial,
    messageId,
    part,
    previousStatus: robot.mq5_code ? 'ready' : 'draft',
    settings,
  }
}

// ---------------------------------------------------------------------
// Talking to Claude and streaming to the browser
// ---------------------------------------------------------------------
function friendlyAIError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
    return 'The AI service key is not valid. Please contact the admin.'
  }
  if (e instanceof Anthropic.NotFoundError) return 'The AI model in the settings was not found. Please contact the admin.'
  if (e instanceof Anthropic.RateLimitError) return 'The AI is very busy right now. Please try again in a minute.'
  if (e instanceof Anthropic.BadRequestError) return 'The AI could not process this request. Please try again, or contact the admin if it keeps happening.'
  if (e instanceof Anthropic.APIConnectionError) return 'Could not reach the AI service. Please try again.'
  if (e instanceof Anthropic.APIError) return 'The AI service is temporarily unavailable. Please try again in a few minutes.'
  return 'Something went wrong while building. Please try again.'
}

async function runJob(job: Job, startedAt: number, send: (o: Record<string, unknown>) => void) {
  send({ type: 'start', robot_id: job.robot.id, request_id: job.requestId, cost: job.cost, balance: job.balance, part: job.part })

  const model = job.settings.ai_model
  const params: Record<string, unknown> = {
    model,
    max_tokens: 64000,
    system: [{ type: 'text', text: job.settings.system_prompt, cache_control: { type: 'ephemeral' } }],
    messages: job.apiMessages,
  }
  if (EFFORT_MODELS.test(model)) params.output_config = { effort: 'medium' } // keeps thinking time reasonable
  if (FALLBACK_MODELS.has(model)) {
    // If the model declines (safety false positive), the API retries on a fallback model.
    params.betas = ['server-side-fallback-2026-07-01']
    params.fallbacks = 'default'
  }

  const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY')!, maxRetries: 1 })
  const ai = client.beta.messages.stream(params as never)

  // Text handling ------------------------------------------------------
  let segment = '' // new text from this part
  let head: string | null = job.partial ? null : '' // joined text before we start forwarding directly
  let headLen = 0 // how much of `segment` is inside `head`
  let shown = job.mode === 'chat' ? visibleChatText(job.partial) : job.partial // what the browser shows now

  const fullText = () => (head === null ? job.partial + segment : head + segment.slice(headLen))

  const emit = (final: boolean) => {
    if (head === null) {
      // Continuation: wait for ~600 characters so repeated text can be removed.
      if (segment.length < 600 && !final) return
      head = joinContinuation(job.partial, segment)
      headLen = segment.length
    }
    const full = fullText()
    const visible = job.mode === 'chat' ? visibleChatText(full) : full
    if (visible.length === shown.length && visible === shown) return
    if (visible.startsWith(shown)) send({ type: 'text', text: visible.slice(shown.length) })
    else send({ type: 'replace', text: visible })
    shown = visible
  }

  // Fast path for build/fix: forward deltas without re-reading the whole text.
  const fastForward = (delta: string) => {
    if (job.mode !== 'chat' && head !== null) {
      send({ type: 'text', text: delta })
      shown += delta
      return true
    }
    return false
  }

  // Time limit ---------------------------------------------------------
  let paused = false
  const msLeft = Math.max(10000, startedAt + TIME_LIMIT_MS - Date.now())
  const timer = setTimeout(() => {
    paused = true
    ai.abort()
  }, msLeft)

  let final: Awaited<ReturnType<typeof ai.finalMessage>> | null = null
  try {
    for await (const event of ai) {
      if (event.type === 'content_block_start' && event.content_block.type === 'thinking') {
        send({ type: 'thinking' })
      } else if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        segment += event.delta.text
        if (!fastForward(event.delta.text)) emit(false)
      }
    }
    final = await ai.finalMessage()
  } catch (e) {
    if (!paused) {
      clearTimeout(timer)
      return await failJob(job, e, send)
    }
  } finally {
    clearTimeout(timer)
  }
  if (head === null && segment) emit(true)
  const full = fullText()

  // Paused by the time limit: save progress and ask the browser to continue.
  if (paused || !final) {
    if (Date.now() - job.requestCreatedAt > MAX_CHAIN_MS || job.part >= MAX_PARTS) {
      return await failJob(job, new Error('Build took too long'), send, 'This build took too long and was stopped. Your credits were refunded. Try a simpler strategy or try again.')
    }
    const messageId = await saveAssistant(job, full)
    send({ type: 'paused', request_id: job.requestId, message_id: messageId, part: job.part + 1 })
    return
  }

  if (final.stop_reason === 'refusal') {
    return await failJob(job, new Error('refusal'), send, 'The AI declined to help with this request. Your credits were refunded.')
  }

  // Success --------------------------------------------------------------
  const code = job.mode === 'chat' ? null : extractMq5(full)
  const fileName = code ? extractFileName(full) ?? `${job.robot.title.replace(/[^A-Za-z0-9_]+/g, '_').slice(0, 40) || 'MK_Robot'}.mq5` : null
  const finalKind: Mode = code ? job.mode : 'chat'
  await saveAssistant(job, job.mode === 'chat' ? visibleChatText(full) : full, finalKind)

  if (code) {
    const update: Record<string, unknown> = { mq5_code: code, file_name: fileName, status: 'ready' }
    if (!job.robot.mq5_code && fileName) update.title = titleFromFileName(fileName) // first build: use a nicer name
    await admin.from('robots').update(update).eq('id', job.robot.id)
  } else {
    await admin.from('robots').update({ status: job.previousStatus === 'building' ? 'draft' : job.previousStatus }).eq('id', job.robot.id)
  }

  const fin = await finishRequest(job.requestId, true, undefined, finalKind)
  const { data: reqRow } = await admin.from('ai_requests').select('cost').eq('id', job.requestId).single()
  send({
    type: 'done',
    robot_id: job.robot.id,
    has_code: Boolean(code),
    file_name: fileName,
    balance: fin.balance,
    charged: reqRow?.cost ?? job.cost,
    truncated: final.stop_reason === 'max_tokens',
  })
}

async function saveAssistant(job: Job, content: string, kind?: Mode): Promise<string> {
  if (job.messageId) {
    await admin.from('messages').update({ content, ...(kind ? { kind } : {}) }).eq('id', job.messageId)
    return job.messageId
  }
  const { data, error } = await admin
    .from('messages')
    .insert({ robot_id: job.robot.id, user_id: job.userId, role: 'assistant', kind: kind ?? job.mode, content })
    .select('id')
    .single()
  if (error || !data) throw new Error('Could not save reply: ' + error?.message)
  job.messageId = data.id
  return data.id
}

async function failJob(job: Job, e: unknown, send: (o: Record<string, unknown>) => void, message?: string) {
  console.error('AI request failed:', e instanceof Error ? e.message : e)
  const fin = await finishRequest(job.requestId, false, e instanceof Error ? e.message : String(e))
  if (job.messageId) await admin.from('messages').delete().eq('id', job.messageId) // drop half-finished reply
  await admin.from('robots').update({ status: job.previousStatus === 'building' ? 'draft' : job.previousStatus }).eq('id', job.robot.id)
  send({ type: 'error', message: message ?? friendlyAIError(e) + ' Your credits were refunded.', refunded: true, balance: fin.balance })
}

function streamJob(job: Job, startedAt: number): Response {
  const enc = new TextEncoder()
  let closed = false
  const body = new ReadableStream({
    async start(controller) {
      const write = (s: string) => {
        if (closed) return
        try {
          controller.enqueue(enc.encode(s))
        } catch {
          closed = true // browser went away; keep working so the result is still saved
        }
      }
      const send = (o: Record<string, unknown>) => write(`data: ${JSON.stringify(o)}\n\n`)
      const ping = setInterval(() => write(': ping\n\n'), 15000)
      try {
        await runJob(job, startedAt, send)
      } catch (e) {
        console.error('runJob crashed', e)
        try {
          await failJob(job, e, send)
        } catch (e2) {
          console.error('failJob crashed', e2)
        }
      } finally {
        clearInterval(ping)
        if (!closed) {
          closed = true
          try {
            controller.close()
          } catch { /* already closed */ }
        }
      }
    },
    cancel() {
      closed = true
    },
  })
  return new Response(body, {
    headers: { ...CORS, 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' },
  })
}

// ---------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------
Deno.serve(async (req) => {
  const startedAt = Date.now()
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'BAD_INPUT', message: 'Invalid request.' }, 400)
  }

  const configured = Boolean(Deno.env.get('ANTHROPIC_API_KEY'))
  if (body.mode === 'status') return json({ configured })

  // Who is calling? (checks the login token)
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: auth, error: authError } = await admin.auth.getUser(token)
  if (authError || !auth?.user) return json({ error: 'UNAUTHORIZED', message: 'Please log in again.' }, 401)

  if (!configured) {
    return json({ error: 'AI_NOT_CONFIGURED', message: 'AI builder not configured yet. Please try again later.' }, 503)
  }

  try {
    let job: Job
    if (body.mode === 'continue') job = await prepareContinue(body, auth.user.id)
    else if (body.mode === 'chat' || body.mode === 'build' || body.mode === 'fix') job = await prepareNew(body, auth.user.id)
    else return json({ error: 'BAD_INPUT', message: 'Unknown mode.' }, 400)
    return streamJob(job, startedAt)
  } catch (e) {
    if (e instanceof UserError) return json({ error: e.code, message: e.message }, e.status)
    console.error('prepare failed', e)
    return json({ error: 'SERVER_ERROR', message: 'Something went wrong. Please try again.' }, 500)
  }
})
