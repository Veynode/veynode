import { type Coloured, type Token, tokensOf } from "./coloured"

/** Only the colours: a bold letter could be wider than the one that is typed over it. */
const plain = ({ content, color }: Token): Token => ({ content, color })

/** Of a line in its pieces the part from there to there. */
function cut(tokens: readonly Token[], from: number, to: number): Token[] {
  const part: Token[] = []
  let at = 0
  for (const token of tokens) {
    const content = token.content.slice(Math.max(0, from - at), Math.max(0, to - at))
    if (content) part.push({ ...token, content })
    at += token.content.length
  }
  return part
}

const alike = (one: string, other: string, most: number, fromEnd: boolean) => {
  let count = 0
  while (
    count < most &&
    (fromEnd ? one[one.length - 1 - count] === other[other.length - 1 - count] : one[count] === other[count])
  )
    count++
  return count
}

/** The colours of a line for what it says now: what was typed looks as the letter before it. */
export function carried(tokens: readonly Token[], line: string): Token[] | undefined {
  const was = tokens.map(({ content }) => content).join("")
  if (was === line) return tokens.map(plain)
  const least = Math.min(was.length, line.length)
  // Not between the two halves of a sign such as an emoji: each would be drawn by itself, as a box.
  let start = alike(was, line, least, false)
  if (/[\uD800-\uDBFF]/.test(line.charAt(start - 1))) start--
  let end = alike(was, line, least - start, true)
  if (/[\uDC00-\uDFFF]/.test(line.charAt(line.length - end))) end--
  if (start + end === 0) return undefined
  const typed = line.slice(start, line.length - end)
  const beside = cut(tokens, Math.max(0, start - 1), Math.max(1, start))[0]
  return [
    ...cut(tokens, 0, start),
    ...(typed ? [{ ...beside, content: typed }] : []),
    ...cut(tokens, was.length - end, was.length),
  ].map(plain)
}

/**
 * The colours of a text while it is written in, from when it was coloured last: the lines before and after what has
 * changed since have the same ones, wherever they are now, and those between them as far as they fit.
 */
export function lineSources(coloured: Coloured, before: readonly string[], now: readonly string[]) {
  const least = Math.min(before.length, now.length)
  let start = before === now ? least : 0
  while (start < least && before[start] === now[start]) start++
  let end = 0
  while (end < least - start && before[before.length - 1 - end] === now[now.length - 1 - end]) end++
  /** What Return has moved down from the end of a line keeps its colours, behind however far in it is now. */
  const splitOff = (line: number): Token[] | undefined => {
    const from = before.length - end - 1
    if (now.length <= before.length || line !== now.length - end - 1 || from < start) return undefined
    const text = now[line]!
    const rest = text.trimStart()
    const was = before[from]!
    const tokens = rest && was.endsWith(rest) ? tokensOf(coloured, from) : undefined
    if (!tokens) return undefined
    const indent = text.slice(0, text.length - rest.length)
    return [...(indent ? [{ content: indent }] : []), ...cut(tokens, was.length - rest.length, was.length).map(plain)]
  }
  const from = (line: number) => {
    if (line >= now.length - end) return line - now.length + before.length
    return line < before.length - end ? line : undefined
  }
  return { coloured, from, splitOff }
}

export function coloursAt(coloured: Coloured, from: number | undefined, text: string): Token[] | undefined {
  const tokens = from === undefined ? undefined : tokensOf(coloured, from)
  return tokens && carried(tokens, text)
}

/** Only unchanged source lines that are still in view keep their decoded tokens. */
type Visible = { previous: ReadonlyMap<number, Token[]>; drawn: Map<number, Token[]> }

export function colourer(coloured: Coloured, before: readonly string[], now: readonly string[]) {
  const { from, splitOff } = lineSources(coloured, before, now)
  return (line: number, visible?: Visible) => {
    const tail = splitOff(line)
    if (tail) return tail
    const source = from(line)
    if (source === undefined) return
    const text = now[line] ?? ""
    if (!visible || before[source] !== text) return coloursAt(coloured, source, text)
    const tokens = visible.previous.get(source) ?? coloursAt(coloured, source, text)
    if (tokens) visible.drawn.set(source, tokens)
    return tokens
  }
}
