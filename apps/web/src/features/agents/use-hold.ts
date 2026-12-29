import { type RefObject, useEffect, useState } from "react"

/** After a finger has gone its click still comes, and often another one. */
const AFTER_TOUCH_MS = 1000

/**
 * Whether a finger or the mouse is on this element, so that nothing in it may move by itself: a press would meet another
 * row. `key`: with another one the element is another one too.
 */
export function useHold(box: RefObject<HTMLElement | null>, key: unknown): boolean {
  const [isHeld, setHeld] = useState(false)
  useEffect(() => {
    const el = box.current
    if (!el) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const hold = () => {
      clearTimeout(timer)
      setHeld(true)
    }
    const release = () => {
      clearTimeout(timer)
      setHeld(false)
    }
    // A finger says so by its touches: its pointer is gone as soon as the list scrolls under it.
    const mouse = ({ pointerType }: PointerEvent) => pointerType !== "touch" && hold()
    const mouseGone = ({ pointerType }: PointerEvent) => pointerType !== "touch" && release()
    const lifted = ({ touches }: TouchEvent) => {
      if (touches.length > 0) return
      clearTimeout(timer)
      timer = setTimeout(release, AFTER_TOUCH_MS)
    }
    const touched = ({ target }: TouchEvent) => {
      hold()
      // A row that the list takes away as it scrolls under the finger still hears of its end, and nothing around it does.
      for (const end of ["touchend", "touchcancel"] as const)
        (target as HTMLElement).addEventListener(end, lifted, { signal, once: true })
    }
    const listening = new AbortController()
    const { signal } = listening
    el.addEventListener("pointerenter", mouse, { signal })
    // Also when it was there before, or the window was another one meanwhile.
    el.addEventListener("pointermove", mouse, { signal, passive: true })
    el.addEventListener("pointerleave", mouseGone, { signal })
    el.addEventListener("touchstart", touched, { signal, passive: true })
    // Nobody presses anything here while they are elsewhere.
    window.addEventListener("blur", release, { signal })
    return () => {
      listening.abort()
      release()
    }
  }, [box, key])
  return isHeld
}
