import { halves, LAPTOP, useMediaQuery } from "@veynode/ui"
import { type RefObject, useLayoutEffect } from "react"

/**
 * On a screen folded like a laptop the picture of a computer ends at the fold, and the trackpad begins there. How high
 * that leaves it, as `--above-fold` on the element, which then has `data-over-pad` (app.css). Without them it is as high
 * as its picture.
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
    el.dataset.overPad = ""
    return () => {
      observer.disconnect()
      el.style.removeProperty("--above-fold")
      delete el.dataset.overPad
    }
  }, [picture, isFolded])
}
