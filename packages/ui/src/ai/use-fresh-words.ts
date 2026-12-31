import { type RefObject, useLayoutEffect, useState } from "react"

/** The steps in which words come, each a highlight with this name and its number: see ai.css. */
const NAME = "fresh-words"
const STEPS = 4
const STEP_MS = 40
/** An answer with more than this is there already when it is first drawn: it was only out of the page. */
const MOST_AT_FIRST = 200

/** A highlight changes no element, so the words stay as React wrote them, however many there are. */
const highlights = () => {
  if (typeof Highlight === "undefined") return undefined
  return Array.from({ length: STEPS }, (_, i) => {
    const name = `${NAME}-${i + 1}`
    const known = CSS.highlights.get(name) ?? new Highlight()
    CSS.highlights.set(name, known)
    return known
  })
}

type Part = { from: number; to: number; at: number }

/** The texts of the end of an element, from a place in all its text on. */
function endOf(el: Element, length: number, from: number): { text: Text; start: number }[] {
  const texts: { text: Text; start: number }[] = []
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let node = walker.lastChild()
  // The last text is as deep as it goes.
  while (node && node.nodeType !== Node.TEXT_NODE) node = walker.lastChild()
  let start = length
  for (; node && start > from; node = walker.previousNode()) {
    start -= (node as Text).length
    texts.push({ text: node as Text, start })
  }
  return texts
}

/** So much of the end of a text tells where it is in what it has become. */
const TAIL = 40

/**
 * Where the words begin that have come at the end of a text. What is before them may have changed too: long code far from
 * the view is one text, with breaks that it has not once its lines are drawn (see lib/stretch.tsx).
 */
export function freshFrom(was: string, now: string): number {
  if (now.startsWith(was)) return was.length
  const tail = was.slice(-TAIL)
  const at = now.lastIndexOf(tail)
  return at < 0 ? Math.min(was.length, now.length) : at + tail.length
}

/**
 * Lets the words fade in that come to an element from now on, and returns what ends that. It goes by what is in the page,
 * which it hears of before that is painted: Streamdown draws what it was given when it likes.
 */
function fadeIn(el: HTMLElement, all: Highlight[]): () => void {
  const first = el.textContent
  let was = first.length > MOST_AT_FIRST ? first : ""
  let parts: Part[] = []
  let ranges: [Highlight, AbstractRange][] = []
  let timer: ReturnType<typeof setTimeout> | undefined
  const clear = () => {
    for (const [highlight, range] of ranges) highlight.delete(range)
    ranges = []
    clearTimeout(timer)
  }
  const draw = () => {
    clear()
    const now = performance.now()
    const stepOf = ({ at }: Part) => Math.floor((now - at) / STEP_MS)
    parts = parts.filter((part) => part.from < was.length && stepOf(part) < STEPS)
    if (parts.length === 0) return
    const texts = endOf(el, was.length, parts[0]!.from)
    for (const part of parts)
      for (const { text, start } of texts) {
        const from = Math.max(0, part.from - start)
        const to = Math.min(text.length, part.to - start)
        if (from >= to) continue
        const range = new StaticRange({ startContainer: text, startOffset: from, endContainer: text, endOffset: to })
        const highlight = all[stepOf(part)]!
        highlight.add(range)
        ranges.push([highlight, range])
      }
    const next = Math.min(...parts.map((part) => part.at + (stepOf(part) + 1) * STEP_MS))
    // Not a look at each frame: for most of them there is nothing to draw.
    timer = setTimeout(draw, next - performance.now())
  }
  const look = () => {
    const now = el.textContent
    const from = freshFrom(was, now)
    // What still fades goes along when something before it has changed.
    const by = from - was.length
    if (by !== 0) parts = parts.map((part) => ({ ...part, from: Math.max(0, part.from + by), to: part.to + by }))
    if (now.length > from) parts.push({ from, to: now.length, at: performance.now() })
    was = now
    draw()
  }
  const watch = new MutationObserver(look)
  watch.observe(el, { childList: true, characterData: true, subtree: true })
  look()
  return () => {
    watch.disconnect()
    clear()
  }
}

/** The words that come to an answer fade in, from when it is `streaming` on: its last ones come as that ends. */
export function useFreshWords(response: RefObject<HTMLElement | null>, streaming: boolean): void {
  const [isWritten, setIsWritten] = useState(streaming)
  if (streaming && !isWritten) setIsWritten(true)
  useLayoutEffect(() => {
    const all = isWritten ? highlights() : undefined
    return response.current && all ? fadeIn(response.current, all) : undefined
  }, [isWritten, response])
}
