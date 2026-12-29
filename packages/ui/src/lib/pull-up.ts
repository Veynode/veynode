/** Slower than this, in px per ms, a sheet that is let go of rests where it is nearer to. */
const FLICK = 0.4

/** Where a sheet comes to rest that is let go of at this height. `speed`: in px per ms, upwards. */
export function restOf(height: number, speed: number, low: number, high: number): "low" | "high" {
  if (Math.abs(speed) >= FLICK) return speed > 0 ? "high" : "low"
  return height - low > high - height ? "high" : "low"
}

/**
 * Whose a finger is that sets off on a sheet, `by` px down: the sheet's, which it makes higher or lower, or that of what
 * is there already, which scrolls or takes the sheet away.
 */
export function pulls(by: { x: number; y: number }, isUp: boolean, isAtTop: boolean): boolean {
  if (Math.abs(by.x) >= Math.abs(by.y)) return false
  return isUp ? by.y > 0 && isAtTop : by.y < 0
}

/** Of the spring that takes it to rest: without a bounce, there in about 350ms. */
const STIFFNESS = 0.00032
const DAMPING = 2 * Math.sqrt(STIFFNESS)

const HANDLE = '[data-slot="drawer-swipe-handle"]'
const LIST = '[data-slot="dialog-scroll"]'

/**
 * A sheet with a long list opens as high as half the screen (`components.css`), and a finger that goes up on it, on the
 * list too, pulls it up to the screen's edges. There the list scrolls, and from its top a finger takes the sheet down
 * again. From half its height down it is swiped away, which is Base UI's.
 *
 * `data-pulls`: there is more than half the screen shows. `data-up`: it is up. `--rise`: how far it is on its way, for
 * its corners and edges. Called with the sheet in the page, answers with what ends it.
 */
export function pullUp(sheet: HTMLElement): () => void {
  const list = () => sheet.querySelector<HTMLElement>(LIST)
  const isUp = () => sheet.hasAttribute("data-up")
  const canPull = () => sheet.hasAttribute("data-pulls")
  const hasKeyboard = () => document.documentElement.hasAttribute("data-stack-keyboard")

  /** While it is held or on its way. */
  let held: { low: number; high: number; height: number } | undefined
  let frame = 0
  let finger:
    | { x: number; y: number; from: number; last: number; at: number; speed: number; isOurs?: boolean }
    | undefined

  const look = () => {
    if (held || isUp() || hasKeyboard()) return
    const rows = list()
    const isLong = rows !== null && getComputedStyle(sheet).getPropertyValue("--opens-half") !== ""
    sheet.toggleAttribute("data-pulls", isLong && rows.scrollHeight > rows.clientHeight + 1)
  }

  const draw = (height: number) => {
    const { low, high } = held!
    held!.height = height
    sheet.style.height = sheet.style.maxHeight = `${height}px`
    sheet.style.setProperty("--rise", String(Math.min(1, Math.max(0, (height - low) / (high - low || 1)))))
  }
  /** Both heights, measured without what is written on it. */
  const hold = () => {
    cancelAnimationFrame(frame)
    if (held) return
    const wasUp = isUp()
    sheet.style.transition = "none"
    sheet.removeAttribute("data-up")
    const low = sheet.offsetHeight
    sheet.setAttribute("data-up", "")
    const high = sheet.offsetHeight
    held = { low, high, height: wasUp ? high : low }
    draw(held.height)
  }
  const rest = (up: boolean) => {
    held = undefined
    for (const name of ["height", "max-height", "--rise"]) sheet.style.removeProperty(name)
    sheet.toggleAttribute("data-up", up)
    void sheet.offsetHeight // it is there already: no transition to it
    sheet.style.removeProperty("transition")
    look()
  }
  const letGo = (speed: number, to = restOf(held!.height, speed, held!.low, held!.high)) => {
    const target = held![to]
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return rest(to === "high")
    let velocity = speed
    let before = performance.now()
    const step = (now: number) => {
      // In steps of 4ms at most, or a frame that comes late would throw it.
      for (let left = Math.min(64, Math.max(0, now - before)); left > 0; left -= 4) {
        const time = Math.min(4, left)
        velocity += ((target - held!.height) * STIFFNESS - velocity * DAMPING) * time
        held!.height += velocity * time
      }
      before = now
      if (Math.abs(target - held!.height) < 0.5 && Math.abs(velocity) < 0.02) return rest(to === "high")
      draw(held!.height)
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }

  const onStart = (e: TouchEvent) => {
    const { target } = e
    const [touch, second] = e.touches
    // A second finger ends the pull, or the sheet would stand where it is.
    if (second && finger?.isOurs && held) letGo(0)
    finger = undefined
    if (!touch || second || !(target instanceof Node) || !sheet.contains(target)) return
    if (!canPull() || hasKeyboard()) return
    finger = { x: touch.clientX, y: touch.clientY, from: 0, last: touch.clientY, at: e.timeStamp, speed: 0 }
    // Caught on its way.
    if (held) {
      cancelAnimationFrame(frame)
      finger.isOurs = true
      finger.from = held.height
    }
  }
  const onMove = (e: TouchEvent) => {
    const touch = e.touches[0]
    if (!finger || !touch) return
    if (finger.isOurs === undefined) {
      const by = { x: touch.clientX - finger.x, y: touch.clientY - finger.y }
      if (by.x === 0 && by.y === 0) return
      finger.isOurs = e.cancelable && pulls(by, isUp(), (list()?.scrollTop ?? 0) <= 0)
      if (finger.isOurs) {
        hold()
        finger.from = held!.height
      }
    }
    if (!finger.isOurs || !held) return
    // Neither the list nor Base UI, which listens on the document, gets it.
    if (e.cancelable) e.preventDefault()
    e.stopPropagation()
    const time = e.timeStamp - finger.at
    if (time > 0) finger.speed = 0.6 * ((finger.last - touch.clientY) / time) + 0.4 * finger.speed
    finger.last = touch.clientY
    finger.at = e.timeStamp
    draw(Math.min(held.high, Math.max(held.low, finger.from + finger.y - touch.clientY)))
  }
  const onEnd = (e: TouchEvent) => {
    const { isOurs, speed = 0, at = 0 } = finger ?? {}
    finger = undefined
    // It lay still before it was lifted.
    if (isOurs && held) letGo(e.timeStamp - at > 80 ? 0 : speed)
  }
  /** On the handle, as on iOS. */
  const onClick = (e: MouseEvent) => {
    if (!(e.target instanceof Element) || !e.target.closest(HANDLE) || !canPull() || held) return
    const to = isUp() ? "low" : "high"
    hold()
    letGo(0, to)
  }

  const sizes = new ResizeObserver(look)
  sizes.observe(sheet)
  /** What is loaded comes later, and so may the list itself. */
  const parts = new MutationObserver(look)
  parts.observe(sheet, { childList: true, subtree: true })
  look()
  // On the window, so before Base UI.
  const how = { capture: true, passive: false }
  addEventListener("touchstart", onStart, how)
  addEventListener("touchmove", onMove, how)
  addEventListener("touchend", onEnd, how)
  addEventListener("touchcancel", onEnd, how)
  sheet.addEventListener("click", onClick)
  return () => {
    cancelAnimationFrame(frame)
    sizes.disconnect()
    parts.disconnect()
    removeEventListener("touchstart", onStart, how)
    removeEventListener("touchmove", onMove, how)
    removeEventListener("touchend", onEnd, how)
    removeEventListener("touchcancel", onEnd, how)
    sheet.removeEventListener("click", onClick)
  }
}
