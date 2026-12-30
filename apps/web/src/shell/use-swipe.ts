import { type PointerEvent, type TouchEvent, useEffect, useEffectEvent, useRef, useState } from "react"

import { type Behind, BUTTON, followed, isFull, restOf } from "./swipe"
import { SLOP } from "./use-lift"

/** As long as its transition takes in the styles, and a little more. */
const SETTLE_MS = 340
/** A finger that has rested for so long before it lifts was not going anywhere. */
const RESTED_MS = 80

type Finger = { x: number; y: number; from: number; swipes: boolean; last: { x: number; at: number }; speed: number }

/**
 * A row that a finger pulls to the left, off the buttons behind its right edge. How far it is aside is `--swipe` of the
 * row, and it is `data-swiping` while the finger has it: whatever scrolls the list keeps still then. The rest is in the
 * styles of the row, which also needs `touch-action: pan-y`.
 *
 * Only one is open: the next touch anywhere else shuts it, and does nothing besides.
 */
export function useSwipe(options: Omit<Behind, "width"> & { onFull: () => void }) {
  const { buttons, goesFull, onFull } = options
  const [stage, setStage] = useState<"shut" | "moving" | "open" | "shutting">("shut")
  /** Letting go now does what the last button does. */
  const [full, setFull] = useState(false)
  const row = useRef<HTMLElement | undefined>(undefined)
  const finger = useRef<Finger | undefined>(undefined)
  const aside = useRef(0)
  /** What this touch did is all it does: no tap besides. */
  const spent = useRef(false)
  const shutting = useRef<number | undefined>(undefined)

  const put = (to: number) => {
    aside.current = to
    row.current?.style.setProperty("--swipe", `${-to}px`)
  }
  const shut = () => {
    if (!row.current) return
    put(0)
    setFull(false)
    setStage("shutting")
    clearTimeout(shutting.current)
    shutting.current = window.setTimeout(() => setStage("shut"), SETTLE_MS)
  }
  const behind = (): Behind => ({ buttons, goesFull, width: row.current!.offsetWidth })
  const letGo = (speed: number, isMeant: boolean) => {
    row.current!.removeAttribute("data-swiping")
    const rest = restOf(aside.current, speed, behind())
    if (rest === "shut" || (rest === "full" && !isMeant)) return shut()
    put(rest === "full" ? behind().width : buttons * BUTTON)
    setStage("open")
    if (rest === "full") onFull()
  }

  const shutNow = useEffectEvent(shut)
  const isMoving = stage === "moving"
  const lost = useEffectEvent(() => {
    finger.current = undefined
    letGo(0, false)
  })
  useEffect(() => {
    if (!isMoving) return
    // The only finger there is has just come down: nobody told that the one before had gone.
    const touched = ({ touches }: globalThis.TouchEvent) => touches.length === 1 && lost()
    window.addEventListener("touchstart", touched, { capture: true, passive: true })
    return () => window.removeEventListener("touchstart", touched, { capture: true })
  }, [isMoving])
  const isOpen = stage === "open"
  useEffect(() => {
    if (!isOpen) return
    const swallow = (e: globalThis.TouchEvent) => {
      done()
      if (e.type === "touchend" && e.cancelable) e.preventDefault()
    }
    const done = () => {
      window.removeEventListener("touchend", swallow, { capture: true })
      window.removeEventListener("touchcancel", swallow, { capture: true })
    }
    const touched = ({ target }: globalThis.TouchEvent) => {
      if (row.current?.contains(target as Node)) return
      shutNow()
      window.addEventListener("touchend", swallow, { capture: true, passive: false })
      window.addEventListener("touchcancel", swallow, { capture: true })
    }
    window.addEventListener("touchstart", touched, { capture: true, passive: true })
    return () => window.removeEventListener("touchstart", touched, { capture: true })
  }, [isOpen])
  // Its chat began to work meanwhile, say.
  useEffect(() => {
    if (isOpen && buttons === 0) shutNow()
  }, [isOpen, buttons])
  useEffect(() => () => clearTimeout(shutting.current), [])

  return {
    /** The buttons are to be drawn. */
    isOut: stage !== "shut",
    isOpen,
    isFull: full,
    shut,
    handle: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        // A second finger changes nothing of what the first one does: the row would be `data-swiping` for good.
        if (!e.isPrimary) return
        finger.current = undefined
        if (e.pointerType !== "touch" || buttons === 0) return
        row.current = e.currentTarget
        const { clientX: x, clientY: y, timeStamp: at } = e
        finger.current = { x, y, from: aside.current, swipes: false, last: { x, at }, speed: 0 }
      },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        const now = finger.current
        if (!now || !e.isPrimary) return
        const { clientX: x, clientY: y, timeStamp: at } = e
        if (!now.swipes) {
          const right = x - now.x
          const down = y - now.y
          if (Math.hypot(right, down) <= SLOP) return
          if (Math.abs(right) <= Math.abs(down) || (right > 0 && now.from === 0)) {
            finger.current = undefined
            return
          }
          now.swipes = true
          // From here on, so that it does not leap.
          now.x = x
          spent.current = true
          clearTimeout(shutting.current)
          e.currentTarget.setAttribute("data-swiping", "")
          // What is under the finger may be drawn anew meanwhile.
          e.currentTarget.setPointerCapture(e.pointerId)
          setStage("moving")
        }
        if (at > now.last.at) {
          now.speed = 0.7 * ((now.last.x - x) / (at - now.last.at)) + 0.3 * now.speed
          now.last = { x, at }
        }
        put(followed(now.from + now.x - x, options))
        const isNow = isFull(aside.current, behind())
        if (isNow === full) return
        setFull(isNow)
        navigator.vibrate?.(10)
      },
      onPointerUp: (e: PointerEvent<HTMLElement>) => {
        if (!e.isPrimary) return
        const now = finger.current
        finger.current = undefined
        if (now?.swipes) letGo(e.timeStamp - now.last.at > RESTED_MS ? 0 : now.speed, true)
      },
      onPointerCancel: () => {
        const now = finger.current
        finger.current = undefined
        if (now?.swipes) letGo(0, false)
      },
      // Not with the pointer: the buttons on the row keep that to themselves.
      onTouchStart: () => {
        spent.current = false
      },
      onTouchEnd: (e: TouchEvent<HTMLElement>) => {
        if (spent.current) return e.preventDefault()
        // A tap on the row itself shuts it, one on a button is for that.
        if (!isOpen || (e.target as Element).closest('[data-part="swipe"]')) return
        e.preventDefault()
        shut()
      },
    },
  }
}
