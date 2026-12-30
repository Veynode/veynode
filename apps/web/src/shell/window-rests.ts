import { isTextEntry } from "@veynode/keyboard"
import { getBleed, onIos, restingAt } from "@veynode/keyboard/window"

/** So long after a finger has gone the window rests, or is looked at again. */
const RESTS_MS = 400
const MOST_LOOKS = 4
/** The short side of the smallest iPad has more. */
const PHONE = 700

/**
 * Once a page was on the whole screen, and over a reload too, Safari on an iPad lets a finger drag it 32 px down and
 * 20 px up, and leaves it there. Of the first it tells only with a lower `innerHeight`, and there is nothing to scroll
 * back: a px down and up again puts it right (measured on iPadOS 27.3). Not where the page runs under Safari's bars:
 * `@veynode/navigation` holds the window there.
 */
function hold(): void {
  if (!onIos(navigator) || (navigator as { standalone?: boolean }).standalone) return
  if (Math.min(screen.width, screen.height) < PHONE) return
  let timer: ReturnType<typeof setTimeout> | undefined
  let looks = 0
  let isTouched = false
  let size = ""
  const look = () => {
    const { clientHeight, dataset } = document.documentElement
    const isTheirs = document.fullscreenElement || dataset["stackKeyboard"] !== undefined
    if (isTheirs || isTextEntry(document.activeElement) || visualViewport?.scale !== 1) return
    if (getBleed().top > 0 || getBleed().bottom > 0) return
    const rest = restingAt()
    if (Math.abs(window.scrollY - rest) > 0.5) window.scrollTo(0, rest)
    else if (Math.abs(window.innerHeight - clientHeight) > 1) {
      window.scrollTo(0, rest + 1)
      requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, rest)))
    }
    if (++looks < MOST_LOOKS) timer = setTimeout(look, RESTS_MS)
  }
  const begin = () => {
    clearTimeout(timer)
    looks = 0
    if (!isTouched) timer = setTimeout(look, RESTS_MS)
  }
  const lifted = (e: TouchEvent) => {
    isTouched = e.touches.length > 0
    begin()
  }
  const pressed = () => {
    isTouched = true
    clearTimeout(timer)
  }
  // The finger that drags the window by its corner is the system's: of that only the new size tells.
  const resized = () => {
    const now = `${window.outerWidth} ${window.outerHeight}`
    if (now === size) return
    size = now
    begin()
  }
  window.addEventListener("resize", resized)
  document.addEventListener("focusout", begin)
  document.addEventListener("touchstart", pressed, { passive: true })
  document.addEventListener("touchend", lifted)
  document.addEventListener("touchcancel", lifted)
}

if (typeof document !== "undefined") hold()
