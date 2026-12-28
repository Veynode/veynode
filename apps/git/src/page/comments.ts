import type { DiffLine } from "@veynode/ui"

import type { GitScope } from "../git"

/** A line of a diff, to be found again when the file is another one: by what is in it and around it. */
export type Anchor = {
  /** It was removed, and is only in the file before. */
  removed: boolean
  text: string
  /** Its number in its version of the file. */
  no: number
  /** The lines around it there. Null: it is the first or the last. */
  before: string | null
  after: string | null
}

/** What the person says of a line. It is theirs until they send it to the chat. */
export type Comment = {
  id: string
  scope: GitScope
  /** From the repository's top. */
  path: string
  line: Anchor
  /** Empty while it is new. */
  words: string
  /** What is in its field. Undefined: it is not being written. */
  draft?: string | undefined
}

/** What it says now, also in a field that is still open. One that is only emptied there still says what it did. */
export const wordsOf = ({ words, draft }: Comment) => draft?.trim() || words

/** Those that wait to be sent, wherever they are: not one that is only begun. */
export const waiting = (comments: readonly Comment[]) => comments.filter(({ words }) => words !== "")

/** The lines of the version that a line is in, by their places in the diff. */
const versionOf = (lines: DiffLine[], removed: boolean) =>
  lines.flatMap(({ kind }, place) => (kind === (removed ? "add" : "del") ? [] : [place]))

const isRemoved = ({ kind }: DiffLine) => kind === "del"
const numberOf = ({ kind, oldNo, newNo }: DiffLine) => (kind === "del" ? oldNo : newNo) ?? 0

export function anchorOf(lines: DiffLine[], place: number): Anchor {
  const line = lines[place]!
  const version = versionOf(lines, isRemoved(line))
  const at = version.indexOf(place)
  const textAt = (i: number) => lines[version[i] ?? -1]?.text ?? null
  return {
    removed: isRemoved(line),
    text: line.text,
    no: numberOf(line),
    before: textAt(at - 1),
    after: textAt(at + 1),
  }
}

/**
 * Where the line is now. Of several that read the same it is the one with the same lines around it, and then the
 * nearest. Undefined: it is gone, or, as with a lone bracket, nobody can tell which one it was.
 */
export function placeIn(lines: DiffLine[], anchor: Anchor): number | undefined {
  const { removed, text, no, before, after } = anchor
  const version = versionOf(lines, removed)
  const same = version.flatMap((place, i) => {
    const line = lines[place]!
    if (line.text !== text || isRemoved(line) !== removed) return []
    const textAt = (at: number) => lines[version[at] ?? -1]?.text ?? null
    const around = Number(textAt(i - 1) === before) + Number(textAt(i + 1) === after)
    return [{ place, around, far: Math.abs(numberOf(line) - no) }]
  })
  const [best] = same.toSorted((a, b) => b.around - a.around || a.far - b.far)
  if (best?.around === 0 && (same.length > 1 || !/\w/.test(text))) return undefined
  return best?.place
}

/** `path`: as the agent knows it. `no`: its number now. Undefined: the line is another one by now. */
export type Said = { path: string; line: Anchor; no: number | undefined; words: string }

const LONGEST = 200

/** The comments as the agent gets them, file by file, each under the line it is about. */
export function messageOf(comments: Said[]): string {
  const inOrder = comments.toSorted((a, b) => a.path.localeCompare(b.path) || (a.no ?? a.line.no) - (b.no ?? b.line.no))
  const each = inOrder.map(({ path, line, no, words }) => {
    const where =
      no === undefined
        ? `\`${path}\`, ${line.removed ? "removed line" : "line"} ${line.no} before it changed`
        : line.removed
          ? `\`${path}\`, removed line ${no}`
          : `\`${path}:${no}\``
    const text = line.text.trim()
    const code = text.length > LONGEST ? `${text.slice(0, LONGEST)}…` : text
    const ticks = [...code.matchAll(/`+/g)].map(([run]) => run.length)
    const fence = "`".repeat(Math.max(3, ...ticks.map((count) => count + 1)))
    return [where, ...(code ? [fence, code, fence] : []), words].join("\n")
  })
  const title = comments.length === 1 ? "Please address my comment" : `Please address my ${comments.length} comments`
  return [`${title} on the changes:`, ...each].join("\n\n")
}
