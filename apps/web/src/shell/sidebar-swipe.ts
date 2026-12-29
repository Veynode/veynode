import { type RefObject, useEffect, useEffectEvent } from "react"
import { flushSync } from "react-dom"

import { isInstalled } from "./install"

/** From the left edge a browser goes back by itself. */
const EDGE_PX = 28
/** So far a finger goes before it is known what it does. */
const SLOP_PX = 8
/** One that rests first is there to select or to drag something. */
const REST_MS = 350
/** What it did last says how fast it was. */
const SPEED_MS = 80

type Drag = {
  id: number
  x: number
  y: number
  at: number
  /** From where the list is moved: 0 out of sight, 1 in its place. Undefined until the finger has gone sideways. */
  from?: number
  /** How far the list goes, in px. */
  reach: number
  place: number
  trail: { at: number; x: number }[]
}

/** It scrolls sideways itself, or has a use of its own for the finger. */
function takesSideways(target: Element, frame: Element) {
  if (target.closest('input, textarea, [contenteditable="true"], [role="slider"], [role="separator"]')) return true
  for (let el: Element | null = target; el && el !== frame; el = el.parentElement) {
    const { touchAction, overflowX } = getComputedStyle(el)
    if (touchAction !== "auto" && touchAction !== "manipulation") return true
    if (el.scrollWidth > el.clientWidth + 1 && (overflowX === "auto" || overflowX === "scroll")) return true
  }
  return false
}

/**
 * A finger on the page of a wide screen brings the list out with a drag to the right, and pushes it away to the left,
 * on the list or on what is beside a list that `isOver` the page. The list goes along with the finger.
 */
export function useSidebarSwipe(
  frame: RefObject<HTMLElement | null>,
  {
    active,
    isOver,
    open,
    onOpenChange,
  }: { active: boolean; isOver: boolean; open: boolean; onOpenChange: (open: boolean) => void },
) {
  const isOpen = useEffectEvent(() => open)
  const change = useEffectEvent(onOpenChange)
  useEffect(() => {
    const el = frame.current
    if (!active || !el) return
    const part = (slot: string) => el.querySelector<HTMLElement>(`[data-slot="${slot}"]`)
    let drag: Drag | undefined

    const draw = ({ place, reach }: Drag) => {
      const [list, gap, scrim] = [part("sidebar-container"), part("sidebar-gap"), part("sidebar-scrim")]
      if (list) list.style.translate = `${(place - 1) * reach}px`
      if (gap && list && !isOver) gap.style.width = `${place * list.offsetWidth}px`
      if (scrim) scrim.style.opacity = `${place}`
    }
    /** What is left of the way it goes by itself (app.css). */
    const letGo = () => {
      delete el.dataset.swiping
      part("sidebar-container")?.style.removeProperty("translate")
      part("sidebar-gap")?.style.removeProperty("width")
      part("sidebar-scrim")?.style.removeProperty("opacity")
    }
    const drop = () => {
      if (drag?.from !== undefined) letGo()
      drag = undefined
    }
    const start = (e: TouchEvent) => {
      drop()
      const [finger] = e.touches
      const { target } = e
      if (!finger || e.touches.length > 1 || !(target instanceof Element)) return
      if (isOpen()) {
        if (!target.closest('[data-slot="sidebar-container"], [data-slot="sidebar-scrim"]')) return
      } else if (!isInstalled() && finger.clientX < EDGE_PX) return
      if (getSelection()?.isCollapsed === false || takesSideways(target, el)) return
      const { clientX: x, clientY: y } = finger
      drag = { id: finger.identifier, x, y, at: e.timeStamp, reach: 1, place: 0, trail: [] }
    }
    const move = (e: TouchEvent) => {
      if (!drag) return
      const finger = [...e.touches].find(({ identifier }) => identifier === drag?.id)
      if (!finger || e.touches.length > 1) return drop()
      if (drag.from === undefined) {
        const [x, y] = [finger.clientX - drag.x, Math.abs(finger.clientY - drag.y)]
        const along = isOpen() ? -x : x
        const isMeant = along > 3 && along > y * 1.7
        // What is under it has taken it, or the browser already scrolls.
        if (e.defaultPrevented || !e.cancelable || e.timeStamp - drag.at > REST_MS) return drop()
        // From the first move on, or the browser scrolls.
        if (isMeant) e.preventDefault()
        if (Math.max(Math.abs(x), y) < SLOP_PX) return
        const list = part("sidebar-container")
        if (!isMeant || !list) return drop()
        drag.reach = list.offsetLeft + list.offsetWidth
        // It may still be on its way.
        drag.from = (list.getBoundingClientRect().right - el.getBoundingClientRect().left) / drag.reach
        drag.x = finger.clientX
        el.dataset.swiping = ""
      }
      e.preventDefault()
      drag.place = Math.max(0, Math.min(1, drag.from + (finger.clientX - drag.x) / drag.reach))
      drag.trail = [
        ...drag.trail.filter(({ at }) => e.timeStamp - at < SPEED_MS),
        { at: e.timeStamp, x: finger.clientX },
      ]
      draw(drag)
    }
    const end = (e: TouchEvent) => {
      if (drag?.from === undefined || e.type === "touchcancel") return drop()
      const { place, reach, trail } = drag
      const [first, last] = [trail.find(({ at }) => e.timeStamp - at < SPEED_MS), trail.at(-1)]
      const speed = first && last && last.at > first.at ? ((last.x - first.x) / reach / (last.at - first.at)) * 1000 : 0
      // Drawn first, so that it goes on from where the finger has left it.
      flushSync(() => change(place + speed / 2 > 0.5))
      drop()
    }
    el.addEventListener("touchstart", start, { passive: true })
    el.addEventListener("touchmove", move, { passive: false })
    el.addEventListener("touchend", end)
    el.addEventListener("touchcancel", end)
    return () => {
      drop()
      el.removeEventListener("touchstart", start)
      el.removeEventListener("touchmove", move)
      el.removeEventListener("touchend", end)
      el.removeEventListener("touchcancel", end)
    }
  }, [active, isOver, frame])
}
