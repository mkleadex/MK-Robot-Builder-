// Pure helper functions (no Deno / network code) so they are easy to test.

export const CODE_HIDDEN_NOTE = '\n\n_[Code is only written when you press “Build robot”.]_\n\n'

const FENCE = '```'

/** Count ``` fences in a text. An odd number means a code block is still open. */
export function countFences(text: string): number {
  return text.split(FENCE).length - 1
}

/**
 * Finds the robot code in an AI reply: the LAST ```mql5 (or ```mq5/```cpp/```c/```)
 * block. If the block was never closed (reply cut off), returns the rest of the text.
 */
export function extractMq5(text: string): string | null {
  const re = /```[ \t]*(mql5|mq5|cpp|c\+\+|c)?[ \t]*\r?\n([\s\S]*?)(```|$)/gi
  let best: string | null = null
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    const body = m[2].replace(/\s+$/, '')
    // Only treat it as robot code if it looks like MQL5
    if (/OnTick\s*\(|OnInit\s*\(|#property|#include/.test(body)) best = body
    if (m[0].length === 0) re.lastIndex++
  }
  return best ? best + '\n' : null
}

/** "Suggested file name: EMA_Cross.mq5" -> "EMA_Cross.mq5" */
export function extractFileName(text: string): string | null {
  const m = text.match(/suggested\s+file\s*name\s*:?\s*[`*"']*\s*([A-Za-z0-9_\-]{1,60})\.mq5/i)
  return m ? `${m[1]}.mq5` : null
}

/** "EMA_Cross_RSI.mq5" -> "EMA Cross RSI" */
export function titleFromFileName(fileName: string): string {
  return fileName.replace(/\.mq5$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 120) || 'Untitled robot'
}

/**
 * In CHAT mode the AI must not hand out code for free. This returns the text
 * the user may see: complete code blocks are replaced with a note, and an
 * unfinished code block at the end is cut off.
 */
export function visibleChatText(full: string): string {
  let out = ''
  let rest = full
  for (;;) {
    const start = rest.indexOf(FENCE)
    if (start === -1) {
      // Hold back trailing backticks that might be the start of a fence.
      const trail = rest.match(/`{1,2}$/)
      return out + (trail ? rest.slice(0, -trail[0].length) : rest)
    }
    out += rest.slice(0, start)
    const end = rest.indexOf(FENCE, start + 3)
    if (end === -1) return out + CODE_HIDDEN_NOTE // block still being written
    out += CODE_HIDDEN_NOTE
    rest = rest.slice(end + 3)
  }
}

/**
 * Joins a continuation onto a reply that was paused part-way.
 * Removes text the AI repeated from the end of the first part, and a
 * re-opened ```mql5 line if the first part was already inside a code block.
 */
export function joinContinuation(partial: string, continuation: string): string {
  let cont = continuation
  const insideCode = countFences(partial) % 2 === 1
  if (insideCode) {
    cont = cont.replace(/^\s*```[ \t]*(mql5|mq5|cpp|c)?[ \t]*\r?\n/i, '')
  }
  // Longest overlap: the end of `partial` equal to the start of `cont`
  const max = Math.min(600, partial.length, cont.length)
  for (let k = max; k >= 12; k--) {
    if (partial.endsWith(cont.slice(0, k))) {
      cont = cont.slice(k)
      break
    }
  }
  // If the cut happened mid-line, the AI often restarts that whole line.
  const lastNl = partial.lastIndexOf('\n')
  const lastLine = partial.slice(lastNl + 1)
  if (lastLine.trim().length >= 6) {
    const firstLineEnd = cont.indexOf('\n')
    const firstLine = firstLineEnd === -1 ? cont : cont.slice(0, firstLineEnd)
    if (firstLine.trimStart().startsWith(lastLine.trim())) {
      // replace the half-written line with the AI's complete version
      return partial.slice(0, lastNl + 1) + cont
    }
  }
  return partial + cont
}

/** Removes code blocks from older messages to keep the AI request small. */
export function stripCodeBlocks(text: string): string {
  return text.replace(/```[\s\S]*?(```|$)/g, '[code omitted — the latest version is attached below]')
}

/** Last N lines of text, used to tell the AI where to continue from. */
export function lastLines(text: string, n: number): string {
  return text.split('\n').slice(-n).join('\n')
}
