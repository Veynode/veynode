import { flushSync } from "react-dom"
import {
  type FocusEvent,
  type MouseEvent,
  useCallback,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react"

/** So many lines are drawn together. */
export const LINES = 50
/** This far from what can be seen a stretch is drawn, so that a scroll shows it with its colours. */
const AHEAD = 800

/** The lines from `from` up to `to` in stretches: where each begins and ends. */
export const stretchesOf = (from: number, to: number): [from: number, to: number][] =>
  Array.from({ length: Math.ceil((to - from) / LINES) }, (_, i) => {
    const start = from + i * LINES
    return [start, Math.min(start + LINES, to)]
  })

type StretchProps = {
  /** Its lines as they are written. */
  text: string[]
  /** It begins what it is a part of, which is seen from there. */
  first: boolean
  /** Says something of its lines while they are one text. */
  far?: string | undefined
  /** The place of its first line in what it is a part of, for who looks for it there. */
  from?: number | undefined
  /** Draws its lines. */
  children: () => ReactNode
}

/**
 * Some lines of a long text. Thousands of them, each word in its colour, are more than a phone can keep. So away from the
 * view a stretch is one text without colours: as high and as wide, and to be found, selected and read out like the lines.
 */
export function Stretch({ text, first, far = "", from, children }: StretchProps) {
  const ref = useRef<HTMLDivElement>(null)
  const near = useNear(ref, first)
  return (
    <div ref={ref} data-slot="stretch" data-from={from} data-far={near ? undefined : far}>
      {/* The last break ends the last line, also when that is empty. */}
      {near ? children() : `${text.join("\n")}\n`}
    </div>
  )
}

/** Whether it is in view or near it, in what it is scrolled in. `first`: what it counts as until it is there. */
function useNear(ref: RefObject<Element | null>, first: boolean): boolean {
  const [near, setNear] = useState(first)
  useLayoutEffect(() => {
    const element = ref.current!
    const area = scrollAreaOf(element)
    // By where it is, not by what is seen of it: nothing is while the panel around it still opens.
    const look = () => {
      // On a page under another nothing has a place.
      if (area.clientHeight === 0) return
      const [{ top, bottom }, view] = [element.getBoundingClientRect(), area.getBoundingClientRect()]
      // Touching counts, as it does for the observer, which does not call again.
      setNear((bottom >= view.top - AHEAD && top <= view.bottom + AHEAD) || holdsSelection(element))
    }
    look()
    const watch = new IntersectionObserver(look, { root: area, rootMargin: `${AHEAD}px 0px` })
    watch.observe(element)
    return () => watch.disconnect()
  }, [ref])
  return near
}

/** What it is scrolled in, up and down. */
export function scrollAreaOf(element: Element): Element {
  for (let up = element.parentElement; up; up = up.parentElement)
    if (/auto|scroll/.test(getComputedStyle(up).overflowY)) return up
  return document.documentElement
}

/** What is being copied would lose its place if it were drawn in another way. */
function holdsSelection(element: Element): boolean {
  const selection = getSelection()
  if (!selection || selection.isCollapsed) return false
  return element.contains(selection.anchorNode) || element.contains(selection.focusNode)
}

const waiting = new WeakMap<Element, () => void>()
let nearby: IntersectionObserver | undefined

/** Rows inside an existing list cannot own another scroll position. Keep a light,
 * same-height row until it comes close, then retain its controls and their state. */
export function useDeferredRow(index: number, active: boolean, selector: string) {
  const immediate = index < 24 || active
  const [ready, show] = useState(immediate)
  const observe = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    nearby ??= new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) waiting.get(entry.target)?.()
      },
      { rootMargin: "800px 0px", scrollMargin: "800px 0px" },
    )
    waiting.set(el, () => show(true))
    nearby.observe(el)
    return () => {
      nearby?.unobserve(el)
      waiting.delete(el)
    }
  }, [])
  if (ready) return
  if (immediate) {
    show(true)
    return
  }
  // A keyboard or a fast jump can reach the button before the observer does.
  const reveal = (button: HTMLButtonElement) => {
    const row = button.parentElement!
    const area = row.parentElement!
    const next = row.nextElementSibling
    flushSync(() => show(true))
    return (next ? next.previousElementSibling : area.lastElementChild)?.querySelector<HTMLElement>(selector)
  }
  return {
    observe,
    onFocus: ({ currentTarget }: FocusEvent<HTMLButtonElement>) => {
      if (currentTarget.matches(":focus-visible")) reveal(currentTarget)?.focus()
    },
    onClick: ({ currentTarget }: MouseEvent<HTMLButtonElement>) => reveal(currentTarget)?.click(),
  }
}
