import { marked } from "@veynode/protocol/search"

/** How much stands before what was found, in Latin letters. A Chinese one is as wide as two. */
const LEAD = 20
/** The end of a sentence before the one that is shown, with a last Chinese letter or two of it. */
const LEFT_OVER = /^(?:[\u2e80-\u9fff]{1,2}(?=[，。、；：！？]))?[\s,.;:!?)，。、；：！？）」』】”]+/

/** A line in pieces as `marked` has them, begun so near to the first find that a narrow row still shows that. */
export function foundLine(line: string, words: string[]): string[] {
  const [before = "", ...rest] = marked(line, words)
  if (rest.length === 0) return [before]
  const isCut = before.startsWith("…")
  const letters = [...(isCut ? before.slice(1) : before)]
  let from = letters.length
  for (let room = LEAD; from > 0; from--) {
    room -= letters[from - 1]! > "\u2e80" ? 2 : 1
    if (room < 0) break
  }
  let lead = letters.slice(from).join("")
  if (from > 0) {
    // Not from the middle of a word.
    if (/[\w-]/.test(letters[from - 1]!)) lead = lead.replace(/^[\w-]+(?=\W)/, "")
  } else if (!isCut) return [before, ...rest]
  return [`…${lead.replace(LEFT_OVER, "")}`, ...rest]
}
