import { halves, LAPTOP, useMediaQuery } from "@veynode/ui"
import { type RefObject, useLayoutEffect } from "react"

/**
 * On a screen folded like a laptop the picture of a computer ends at the fold, and the trackpad begins there. How high
 * that leaves it, as `--above-fold` on the element; without it, it is as high as its picture. `[data-over-pad]` of app.css takes it.
 */
export function useAboveFold(picture: RefObject<HTMLElement | null>, active: boolean) {
  const isFolded = useMediaQuery(LAPTOP) && active
  useLayoutEffect(() => {
    const el = picture.current
    if (!isFolded || !el?.parentElement) return
    const read = () => {
      const fold = halves()[1]?.y
      // No higher than what the keyboard leaves of the page.
      if (fold !== undefined) el.style.setProperty("--above-fold", `${fold - el.getBoundingClientRect().top}px`)
    }
    read()
    const observer = new ResizeObserver(read)
    observer.observe(el.parentElement)
    return () => {
      observer.disconnect()
      el.style.removeProperty("--above-fold")
    }
  }, [picture, isFolded])
}
