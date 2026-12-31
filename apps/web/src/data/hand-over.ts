import { type Attachment, attachPath } from "@veynode/chat/log"

import { unsent } from "./unsent"

/**
 * A chat went on as another one, at another computer: what was not sent goes along, unless something was written
 * there already. `folders`: of the chat before and now. A file of the first one is named in the second, as it came
 * along, and one from outside it stays. Apart from `unsent`, which every page loads at once.
 */
export function handOver(from: string, to: string, [was, is]: [string, string]): void {
  const { text, attached, named, starting } = unsent.of(from)
  const there = unsent.of(to)
  const has = there.attached.length + there.reading.length + there.sending.length
  if (from === to || starting || there.starting || there.text || has > 0) return
  const going: Attachment[] = []
  const staying: Attachment[] = []
  for (const one of attached) {
    const { content } = one
    if (content.type !== "path") going.push(one)
    else if (content.path.startsWith(was) && /^[\\/]/.test(content.path.slice(was.length))) {
      const rest = content.path.slice(was.length)
      going.push(attachPath(is + (is.includes("\\") ? rest : rest.replaceAll("\\", "/"))))
    } else staying.push(one)
  }
  if (!text && going.length === 0) return
  unsent.change(to, (now) => ({ ...now, text, attached: going, named }))
  unsent.change(from, (now) => ({ ...now, text: "", attached: staying, named: undefined }))
}
