import { Fragment, type ReactNode } from 'react'

/** Tiny formatter: **bold**, `code`, line breaks. Everything is escaped by React. */
function inline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`\n]+`)/g)
  return parts.map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**') && p.length > 4) return <strong key={i} className="text-zinc-50">{p.slice(2, -2)}</strong>
    if (p.startsWith('`') && p.endsWith('`') && p.length > 2) return <code key={i} className="rounded bg-ink-700 px-1 py-0.5 font-mono text-[0.85em] text-gold-200">{p.slice(1, -1)}</code>
    return <Fragment key={i}>{p}</Fragment>
  })
}

function TextPart({ text }: { text: string }) {
  const paragraphs = text.split(/\n{2,}/).filter((p) => p.trim())
  return (
    <>
      {paragraphs.map((p, i) => {
        const lines = p.split('\n')
        const isList = lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l))
        if (isList) {
          return (
            <ul key={i} className="my-2 space-y-1 pl-1">
              {lines.map((l, j) => (
                <li key={j} className="flex gap-2">
                  <span className="text-gold-400">{/^\s*\d/.test(l) ? l.match(/\d+/)?.[0] + '.' : '•'}</span>
                  <span>{inline(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ''))}</span>
                </li>
              ))}
            </ul>
          )
        }
        return (
          <p key={i} className="my-2 first:mt-0 last:mb-0">
            {lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(l.replace(/^#{1,4}\s+/, ''))}
              </Fragment>
            ))}
          </p>
        )
      })}
    </>
  )
}

function CodePart({ code, open, streaming }: { code: string; open: boolean; streaming: boolean }) {
  const lines = code.split('\n')
  if (streaming) {
    // While the AI is writing: show a live tail of the code
    return (
      <div className="my-3 overflow-hidden rounded-xl border border-gold-400/30 bg-[#0d0d12]">
        <div className="flex items-center gap-2 border-b border-ink-700 px-3 py-2 text-xs text-gold-300">
          <span className="h-2 w-2 animate-pulse rounded-full bg-gold-400" /> Writing code… {lines.length} lines
        </div>
        <pre className="max-h-56 overflow-hidden px-3 py-2 font-mono text-[11.5px] leading-5 text-zinc-400">{lines.slice(-12).join('\n')}</pre>
      </div>
    )
  }
  return (
    <details open={open} className="my-3 overflow-hidden rounded-xl border border-ink-700 bg-[#0d0d12]">
      <summary className="cursor-pointer px-3 py-2 text-xs text-zinc-400 hover:text-gold-300">MQL5 code · {lines.length} lines (full file with download is below the chat)</summary>
      <pre className="max-h-80 overflow-auto border-t border-ink-700 px-3 py-2 font-mono text-[11.5px] leading-5 text-zinc-300">{code}</pre>
    </details>
  )
}

/** Renders an AI or user message: text + code blocks. */
export default function MessageContent({ text, streaming = false }: { text: string; streaming?: boolean }) {
  const pieces: { kind: 'text' | 'code'; value: string; closed: boolean }[] = []
  const re = /```[^\n]*\n?([\s\S]*?)(```|$)/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) pieces.push({ kind: 'text', value: text.slice(last, m.index), closed: true })
    pieces.push({ kind: 'code', value: m[1].replace(/\n$/, ''), closed: m[2] === '```' })
    last = m.index + m[0].length
    if (m[0].length === 0) re.lastIndex++
  }
  if (last < text.length) pieces.push({ kind: 'text', value: text.slice(last), closed: true })

  return (
    <div className="break-words text-sm leading-relaxed">
      {pieces.map((p, i) =>
        p.kind === 'text' ? (
          <TextPart key={i} text={p.value} />
        ) : (
          <CodePart key={i} code={p.value} open={false} streaming={streaming && !p.closed} />
        ),
      )}
    </div>
  )
}
