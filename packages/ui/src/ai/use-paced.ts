import { type RefObject, useLayoutEffect, useRef, useState } from "react"

/** From so many rows or points on, a table or a list is long: a phone then draws it for longer than a frame. */
const LONG = 40
/** Drawing a long one takes no more than one part in so many of the time there is. */
const SHARE = 4
/** What is drawn faster has no need to wait. */
const FAST_MS = 8
/** So long the next words wait at most, however slow the device is. */
const MOST_MS = 300

/** So long after the start of one draw comes the next. */
const paceOf = (took: number) => (took < FAST_MS ? 0 : Math.min(took * SHARE, MOST_MS))

/** What an answer ends with is a table or a list, and a long one. */
function endsLong(response: HTMLElement | null): boolean {
  const last = response?.firstElementChild?.lastElementChild
  if (!last?.matches("ol, ul, [data-slot=response-table]")) return false
  // Count direct items first, without visiting every word of a long list.
  return last.childElementCount >= LONG || last.querySelectorAll("tr, li").length >= LONG
}

/**
 * Complex tables and lists can take longer to draw than the time between words. While one is growing, draw in
 * larger steps according to the cost of the last one. Show all remaining words as soon as the answer ends.
 */
export function usePaced(text: string, streaming: boolean, response: RefObject<HTMLElement | null>): string {
  /** What is drawn of an answer that ends long. Undefined: all there is. */
  const [held, setHeld] = useState<string>()
  if (!streaming && held !== undefined) setHeld(undefined)
  const shown = streaming && held !== undefined ? held : text
  const last = useRef({ from: 0, took: 0 })
  useLayoutEffect(() => {
    last.current.took = performance.now() - last.current.from
    const isLong = streaming && endsLong(response.current)
    // What flows starts no draw here: without this, the time since the last one would pass for how long the next took.
    if (!isLong) last.current.from = 0
    if (streaming) setHeld(isLong ? shown : undefined)
  }, [shown, streaming, response])
  useLayoutEffect(() => {
    if (!streaming || held === undefined || held === text) return
    const draw = () => {
      last.current.from = performance.now()
      setHeld(text)
    }
    const wait = last.current.from + paceOf(last.current.took) - performance.now()
    if (wait <= 0) return draw()
    const timer = setTimeout(draw, wait)
    return () => clearTimeout(timer)
  }, [text, held, streaming])
  return shown
}
