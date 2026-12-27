/** A row that is drawn. `row`: which one it is of all there are. `wraps`: its line goes on in the next. */
export type Row = { row: number; text: string; wraps: boolean }
/** `row`: which one of those that are drawn. */
type Place = { row: number; at: number }
export type Span = { from: Place; to: Place }

/** Where the word at `at` begins and ends. A path, an address or an option with its value is one. */
export function wordAt(text: string, at: number): { start: number; end: number } | undefined {
  const [before] = /[^\s"'`()[\]{}<>|,;│]*$/.exec(text.slice(0, at))!
  const [after] = /^[^\s"'`()[\]{}<>|,;│]*/.exec(text.slice(at))!
  if (!before && !after) return
  // The end of a sentence is not one of the address before it.
  const word = (before + after).replace(/(?<=[^.:!?])[.:!?]+$/, "")
  return { start: at - before.length, end: at - before.length + word.length }
}

/** Whoever fills the width leaves so much at the edge: as in sign-in-page.ts of the node. */
const EDGE = 2

/**
 * The address in this row, if a program that has the whole screen has broken it at the edge itself: the terminal takes
 * its rows for lines of their own. Each but the last is full, and each but the first has nothing else in it.
 */
export function brokenAddress(rows: readonly Row[], row: number, cols: number): Span | undefined {
  const goesOn = (at: number) =>
    isNext(rows, at) &&
    !rows[at]!.wraps &&
    rows[at]!.text.trimEnd().length >= cols - EDGE &&
    /^\s*\S+\s*$/.test(rows[at + 1]!.text)
  let [first, last] = [row, row]
  while (!ADDRESS.test(rows[first]!.text) && goesOn(first - 1)) first--
  const at = rows[first]!.text.search(ADDRESS)
  if (at < 0) return
  while (goesOn(last)) last++
  return last > first ? { from: { row: first, at }, to: trimmed(rows, last, last).to } : undefined
}

/** One that goes on to the end of its row. */
const ADDRESS = /https?:\/\/\S+\s*$/

/** What is in it, in one line. */
export const joined = (rows: readonly Row[], { from, to }: Span): string =>
  rows
    .slice(from.row, to.row + 1)
    .map(({ text }, at) => text.slice(at === 0 ? from.at : 0).trim())
    .join("")

export const isSame = (one: Span, other: Span) => !isLarger(one, other) && !isLarger(other, one)

/** The word there, also where it goes on in the next row. */
export function wordSpan(rows: readonly Row[], { row, at }: Place, cols: number): Span | undefined {
  const broken = brokenAddress(rows, row, cols)
  if (broken && !isBefore({ row, at }, broken.from)) return broken
  const { first, last } = lineOf(rows, row, row)
  const line = rows.slice(first, last + 1).map(({ text }) => text)
  const word = wordAt(line.join(""), line.slice(0, row - first).join("").length + at)
  if (!word) return
  const placeOf = (offset: number, isEnd: boolean): Place => {
    let [left, index] = [offset, 0]
    // Between two rows: at the end of the first, or not.
    while (index < line.length - 1 && (isEnd ? left > line[index]!.length : left >= line[index]!.length))
      left -= line[index++]!.length
    return { row: first + index, at: left }
  }
  return { from: placeOf(word.start, false), to: placeOf(word.end, true) }
}

/** The next larger one: the whole line, and then all lines around it up to a blank one. Undefined: only all is larger. */
export function widerSpan(rows: readonly Row[], span: Span, total: number): Span | undefined {
  const line = lineOf(rows, span.from.row, span.to.row)
  const lines = trimmed(rows, line.first, line.last)
  if (isLarger(lines, span)) return lines
  let { first, last } = line
  while (isNext(rows, first - 1) && !isBlank(rows[first - 1]!)) first--
  while (isNext(rows, last) && !isBlank(rows[last + 1]!)) last++
  // It goes on in rows that are not drawn: a part of it would be taken for the whole.
  const isCut =
    (!isNext(rows, first - 1) && rows[first]!.row > 0) || (!isNext(rows, last) && rows[last]!.row < total - 1)
  const block = trimmed(rows, first, last)
  return !isCut && isLarger(block, span) ? block : undefined
}

/** Between what was printed before and the screen, rows may be missing. */
const isNext = (rows: readonly Row[], at: number) => rows[at] !== undefined && rows[at + 1]?.row === rows[at].row + 1

const isBlank = ({ text }: Row) => !text.trim()

function lineOf(rows: readonly Row[], from: number, to: number): { first: number; last: number } {
  let [first, last] = [from, to]
  while (isNext(rows, first - 1) && rows[first - 1]!.wraps) first--
  while (isNext(rows, last) && rows[last]!.wraps) last++
  return { first, last }
}

function trimmed(rows: readonly Row[], first: number, last: number): Span {
  const at = rows[first]!.text.search(/\S|$/)
  return { from: { row: first, at }, to: { row: last, at: rows[last]!.text.trimEnd().length } }
}

const isBefore = (one: Place, other: Place) => one.row < other.row || (one.row === other.row && one.at < other.at)

const isLarger = (one: Span, other: Span) => isBefore(one.from, other.from) || isBefore(other.to, one.to)
