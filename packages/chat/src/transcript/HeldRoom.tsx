import { HOLD_ROOM } from "@veynode/ui"
import { type RefObject, useEffect, useLayoutEffect, useRef } from "react"

export type HeldRoomProps = {
  /** All that scrolls. */
  content: RefObject<HTMLElement | null>
  /** What is before the first row and after the last one: as high as what covers the view there. */
  start: RefObject<HTMLElement | null>
  end: RefObject<HTMLElement | null>
  /** The row that began the turn. */
  turn: string | undefined
  /** Which time it is in that turn, as an id. Another one holds the room anew. */
  by: string | undefined
  /** Whether a row is still there. */
  has: (id: string) => boolean
  /** What comes is the past: nobody sees anything go. */
  still: boolean
}

/**
 * What was last in the talk goes, and what comes in its place is lower at first: the talk stays as high as it was, so
 * nothing above moves down, and up again a moment later. The next turn begins in what is left of the room. The same
 * when something in the talk says that it gets lower (`HOLD_ROOM`).
 *
 * It never takes all of what nothing covers: a card higher than the view would else leave nothing to see.
 *
 * A message that was sent has a whole view of room, for its answer (`giveScreenful`, by MessageList). That stays.
 *
 * It is given back at another width, when the turn itself is gone, as after a change of its message, and with the next
 * turn if it is so high that nothing of the talk would be seen above it.
 *
 * It stands before the list, as its effect has to come before that of the list: until then the list has the height it
 * had, and only after that it looks where its end is.
 */
export function HeldRoom({ content, start, end, turn, by, has, still }: HeldRoomProps) {
  const before = useRef({ turn, by })
  /** As it was last painted. */
  const height = useRef(0)
  useLayoutEffect(() => {
    const last = before.current
    if (turn === last.turn && by === last.by) return
    before.current = { turn, by }
    const el = content.current
    if (!el) return
    const isGone = last.turn !== undefined && !has(last.turn)
    // Asked only where it matters: the answer takes a layout of its own, just as the message was sent.
    const mayGiveBack = turn !== last.turn && (by !== last.by || hasRoom(el))
    if (still || isGone || (mayGiveBack && isTooHigh(el, start.current, end.current))) hold(el, "")
    // What is not in the list is gone by now, and the talk lower by it: as high as it was seen.
    else if (by && by !== last.by) hold(el, height.current ? `${height.current}px` : getComputedStyle(el).height)
  })

  useEffect(() => {
    const el = content.current
    const keep = () => {
      if (el) hold(el, getComputedStyle(el).height)
    }
    el?.addEventListener(HOLD_ROOM, keep)
    return () => el?.removeEventListener(HOLD_ROOM, keep)
  }, [content])

  useEffect(() => {
    const painted = new ResizeObserver(([entry]) => {
      // A page under another one has none.
      const now = entry?.borderBoxSize[0]?.blockSize
      if (now) height.current = now
    })
    if (content.current) painted.observe(content.current)
    return () => painted.disconnect()
  }, [content])

  useEffect(() => {
    let width = 0
    const watch = new ResizeObserver(([entry]) => {
      const now = entry?.contentRect.width
      // A page under another one has none, and is as it was when it is back.
      if (!now || now === width) return
      if (width && content.current) hold(content.current, "")
      width = now
    })
    // It is as wide as the content, and no higher when more comes.
    if (start.current) watch.observe(start.current)
    // What goes makes one of these lower, and this is before that is seen.
    const room = new ResizeObserver(() => content.current && limit(content.current, start.current, end.current))
    for (const child of content.current?.children ?? []) room.observe(child)
    return () => {
      watch.disconnect()
      room.disconnect()
    }
  }, [content, start, end])
  return null
}

// Out here: React Compiler skips a component that writes to an element it was given.
function hold(content: HTMLElement, minHeight: string) {
  content.style.minHeight = minHeight
  if (!minHeight) giveScreenful(content, undefined)
}

const hasRoom = (content: HTMLElement) => content.style.minHeight !== "" || content.dataset.screenful !== undefined

/**
 * Room for a whole view after the first `above` px of the talk. By the height of the view in CSS, on the box around the
 * content: the keyboard changes the view and looks at once where all ends up, and with a height in px the talk would leap
 * there and back.
 */
export function giveScreenful(content: HTMLElement, above: number | undefined) {
  const around = content.parentElement!
  if (above === undefined) {
    delete content.dataset.screenful
    around.style.minHeight = ""
    return
  }
  content.dataset.screenful = `${above}`
  around.style.minHeight = `calc(100% + ${Math.max(0, above)}px)`
}

/** So much of the talk stays in sight above the room. */
const IN_SIGHT = 120

/** Gives back what of the room below the last thing would leave less than that of the talk in sight. */
function limit(content: HTMLElement, start: HTMLElement | null, end: HTMLElement | null) {
  const held = Number.parseFloat(content.style.minHeight)
  if (!held || !end) return
  const over = roomIn(content, end) - (uncovered(content, start, end) - IN_SIGHT)
  // A page under another one has no size.
  if (over <= 0 || !content.offsetHeight) return
  content.style.minHeight = `${held - over}px`
}

const roomIn = (box: HTMLElement, end: HTMLElement) =>
  box.getBoundingClientRect().bottom - end.getBoundingClientRect().bottom

/** How much of the view nothing covers. All there is without a view. */
function uncovered(content: HTMLElement, start: HTMLElement | null, end: HTMLElement | null): number {
  const view = content.closest('[data-slot="transcript-viewport"]')
  if (!view || !start || !end) return 0
  return view.clientHeight - start.offsetHeight - end.offsetHeight
}

/** Of a view at the end of the talk, the room would take all that nothing covers. */
function isTooHigh(content: HTMLElement, start: HTMLElement | null, end: HTMLElement | null): boolean {
  return !end || roomIn(content.parentElement!, end) > uncovered(content, start, end)
}
