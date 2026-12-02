import { useState } from 'react'
import { copyText, downloadTextFile } from '../lib/download'

/** Shows .mq5 code with line numbers plus "Copy" and "Download .mq5" buttons. */
export default function CodeViewer({ code, fileName, maxHeight = 'max-h-[520px]' }: { code: string; fileName: string; maxHeight?: string }) {
  const [copied, setCopied] = useState(false)
  const lines = code.replace(/\r\n/g, '\n').split('\n')

  const onCopy = async () => {
    if (await copyText(code)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-ink-700 bg-[#0d0d12]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-700 bg-ink-900 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="rounded-md bg-gold-400/15 px-2 py-0.5 font-mono text-[11px] font-medium text-gold-300">MQL5</span>
          <span className="truncate font-mono text-sm text-zinc-200">{fileName}</span>
          <span className="hidden text-xs text-zinc-500 sm:inline">· {lines.length} lines</span>
        </div>
        <div className="flex gap-2">
          <button onClick={onCopy} className="btn-ghost px-3 py-1.5 text-xs">
            {copied ? 'Copied ✓' : 'Copy'}
          </button>
          <button onClick={() => downloadTextFile(code, fileName)} className="btn-gold px-3 py-1.5 text-xs">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Download .mq5
          </button>
        </div>
      </div>
      <div className={`overflow-auto ${maxHeight}`}>
        <pre className="font-mono text-[12.5px] leading-6">
          <code className="grid grid-cols-[auto_1fr]">
            {lines.map((line, i) => (
              <span key={i} className="contents">
                <span className="sticky left-0 select-none bg-[#0d0d12] pl-4 pr-4 text-right text-zinc-600">{i + 1}</span>
                <span className="whitespace-pre pr-6 text-zinc-200">{line || ' '}</span>
              </span>
            ))}
          </code>
        </pre>
      </div>
    </div>
  )
}
