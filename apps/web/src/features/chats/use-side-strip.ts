import { useCallback, useState } from "react"

/** Room enough for a column of buttons. A camera beside the screen of an Android phone takes less. */
const WIDE = 60

/**
 * The side of a phone that the system alone has a strip of, as on an iPhone Duo's outer screen, where its own apps stand
 * their bars. A notch or an island on a phone on its side takes as much at both, and that is none. CSS cannot choose a
 * look by the size of an inset, so the element that takes the ref is as wide as the left one and as high as the right
 * one, and is measured.
 */
export function useSideStrip() {
  const [side, setSide] = useState<"left" | "right">()
  const ref = useCallback((probe: HTMLElement | null) => {
    if (!probe) return
    const observer = new ResizeObserver(() => {
      const { offsetWidth: left, offsetHeight: right } = probe
      setSide(left >= WIDE && right < WIDE ? "left" : right >= WIDE && left < WIDE ? "right" : undefined)
    })
    // Not only its content: without any inset that stays empty, and nothing would be said.
    observer.observe(probe, { box: "border-box" })
    return () => observer.disconnect()
  }, [])
  return [ref, side] as const
}
