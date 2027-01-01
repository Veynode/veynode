import { type RefObject, useCallback, useLayoutEffect, useMemo, useState } from "react"

/** What decides where a line breaks. In px; `letter` is the widest of ASCII; in code all are as wide. */
type Measure = { room: number; letter: number; height: number }
/** The heights of the lines that break, for one width. */
type Known = { of: Measure | undefined; heights: Map<string, number> }

const SAMPLE = "W".repeat(20)

/** The same gutter and text width as a CodeLine. */
function grid(): { line: HTMLElement; box: HTMLElement } {
  const line = document.createElement("div")
  line.dataset.slot = "code-line"
  const box = document.createElement("div")
  box.dataset.slot = "code-text"
  line.append(document.createElement("span"), box)
  return { line, box }
}

function wordsOf(text: string) {
  const words = document.createElement("span")
  words.textContent = text || "\u200b"
  return words
}

/** Has the browser lay lines out where nobody sees them, and reads that at once. */
function laidOut<T>(among: HTMLElement, line: HTMLElement, read: () => T): T {
  const host = document.createElement("div")
  host.style.cssText = "position:absolute;inset-inline:0;top:0;height:0;overflow:hidden;visibility:hidden"
  host.append(line)
  among.append(host)
  const found = read()
  host.remove()
  return found
}

function measure(among: HTMLElement): Measure | undefined {
  const { line, box } = grid()
  box.append(wordsOf(SAMPLE))
  return laidOut(among, line, () => {
    const room = box.getBoundingClientRect().width
    const letter = box.firstElementChild!.getBoundingClientRect().width / SAMPLE.length
    // Out of sight it has no width.
    return room > 0 && letter > 0 ? { room, letter, height: line.getBoundingClientRect().height } : undefined
  })
}

const NARROW = /^[ -~\t]*$/
/** Tabs count as the four letters that they are at most. */
const lengthOf = (line: string) => (line.includes("\t") ? line.replaceAll("\t", "    ").length : line.length)

/** Where the lines begin with what is known by now, and which of them the browser is still to be asked about. */
function placesOf(
  lines: readonly string[],
  by: Measure | undefined,
  known: Known,
  last: ReadonlyMap<"places", Float64Array>,
) {
  const before = last.get("places")
  const places = new Float64Array(lines.length + 1)
  const starts = new Uint32Array(lines.length + 1)
  const unknown = new Set<string>()
  const height = by?.height ?? 20
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    starts[i + 1] = starts[i]! + line.length + 1
    let own = height
    if (by && !(line.length * by.letter <= by.room && NARROW.test(line) && lengthOf(line) * by.letter <= by.room)) {
      // What is known of another width does not count.
      const read = known.of === by ? known.heights.get(line) : undefined
      if (read === undefined) unknown.add(line)
      // Until it is asked it is never lower than what was there: lower for a moment, and a text scrolled to its
      // end would be pulled down with it.
      const was = before && i + 1 < before.length ? before[i + 1]! - before[i]! : 0
      own = read ?? Math.max(was, height * Math.ceil((line.length * by.letter) / by.room))
    }
    places[i + 1] = places[i]! + own
  }
  return { places, starts, unknown }
}

/**
 * Where each line of a text begins, in px, and where the last one ends. Most lines are as high as one: of the others
 * only the browser knows where they break, and is asked once for each. `ready`: before that it is a guess. `among`:
 * what the lines are drawn in. `by`: another object once the lines break elsewhere.
 */
export function useLinePlaces(lines: readonly string[], among: RefObject<HTMLElement | null>) {
  const [by, setBy] = useState<Measure>()
  /** Another object once more heights are known. */
  const [known, setKnown] = useState<Known>(() => ({ of: undefined, heights: new Map() }))
  /** The places given last. No state: nothing is drawn anew for them. */
  const [last] = useState(() => new Map<"places", Float64Array>())

  const { places, starts, unknown } = useMemo(() => placesOf(lines, by, known, last), [lines, by, known, last])

  const look = useCallback(() => {
    if (!among.current) return
    const now = measure(among.current)
    if (!now) return
    setBy((before) => {
      if (before && before.room === now.room && before.letter === now.letter && before.height === now.height)
        return before
      return now
    })
  }, [among])
  useLayoutEffect(() => {
    look()
    const observer = new ResizeObserver(look)
    if (among.current) observer.observe(among.current)
    // The letters of the page's own font may come later than its text.
    document.fonts?.addEventListener("loadingdone", look)
    return () => {
      observer.disconnect()
      document.fonts?.removeEventListener("loadingdone", look)
    }
  }, [among, look])

  useLayoutEffect(() => {
    last.set("places", places)
  }, [places, last])
  useLayoutEffect(() => {
    if (unknown.size === 0 || !among.current) return
    const texts = [...unknown]
    // Share the gutter and grid across the batch. Keep the inline span inside
    // each block: WebKit can wrap the same text differently without it.
    const { line, box } = grid()
    // The box supplies the font and wrapping rules. Keep thousands of temporary
    // descendants out of the page's selector matching and mutation observers.
    const root = box.attachShadow({ mode: "closed" })
    const drawn = texts.map((text) => {
      const row = document.createElement("div")
      row.append(wordsOf(text))
      root.append(row)
      return row
    })
    const heights = laidOut(among.current, line, () => drawn.map((row) => row.getBoundingClientRect().height))
    // While it is hidden nothing has a height.
    if (heights.includes(0)) return
    const found = known.of === by ? known.heights : new Map<string, number>()
    for (const [i, text] of texts.entries()) found.set(text, heights[i]!)
    setKnown({ of: by, heights: found })
  }, [unknown, known, by, among])

  return { places, starts, by, ready: by !== undefined && unknown.size === 0 }
}

/** The line at a pixel or character offset, from 0. The final entry is past the last line. */
export function lineAt(places: Float64Array | Uint32Array, offset: number): number {
  let from = 0
  let to = places.length - 2
  while (from < to) {
    const middle = (from + to + 1) >> 1
    if (places[middle]! <= offset) from = middle
    else to = middle - 1
  }
  return Math.max(0, from)
}

/** Which line one is, from 0, once the text is another one: as far as what is before or after it is still the same. */
export function movedLine(before: readonly string[], now: readonly string[], line: number): number {
  const least = Math.min(before.length, now.length)
  let start = 0
  while (start < least && before[start] === now[start]) start++
  if (line < start) return line
  let end = 0
  while (end < least - start && before[before.length - 1 - end] === now[now.length - 1 - end]) end++
  const moved = line >= before.length - end ? line + now.length - before.length : line
  return Math.max(0, Math.min(moved, now.length - 1))
}
