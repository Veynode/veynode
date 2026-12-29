/** Only what the fingers did last counts, and nothing when they rested before they left. */
const LAST_MS = 80
const REST_MS = 50
/** px in a ms. Slower than this it does not go on, or stops. */
const SLOW = 0.05
const START = 0.2
/** After so long it goes about a third as fast. */
const FADE_MS = 325
/** The second of two fingers leaves so soon after the first, and moves a little on its way. */
const LEAVING_MS = 100

type Step = { x: number; y: number; at: number }

/** How fast the fingers went when they left, in px in a ms. */
export function speedOf(steps: Step[], now: number): { x: number; y: number } {
  const newest = steps.at(-1)
  if (!newest || now - newest.at > REST_MS) return { x: 0, y: 0 }
  const recent = steps.filter(({ at }) => newest.at - at <= LAST_MS)
  // The first of them only says when it began.
  const ms = newest.at - recent[0]!.at
  if (ms <= 0) return { x: 0, y: 0 }
  const sum = (axis: "x" | "y") => recent.slice(1).reduce((all, step) => all + step[axis], 0) / ms
  return { x: sum("x"), y: sum("y") }
}

/** px that the stick is pushed: nothing happens before the first, and it goes no faster after the second. */
const STICK = { from: 6, to: 56 }
/** px in a ms. */
const STICK_SPEED = { from: 0.08, to: 1.6 }

type Point = { x: number; y: number }

/**
 * How far a finger has pushed the stick from where it took it. One that goes on after the stick is at its end takes
 * that place along, so that on its way back the stick follows at once.
 */
export function pushStick(from: Point, finger: Point): { from: Point; by: Point } {
  const [x, y] = [finger.x - from.x, finger.y - from.y]
  const part = Math.min(1, STICK.to / Math.hypot(x, y))
  const by = { x: x * part, y: y * part }
  return { from: { x: finger.x - by.x, y: finger.y - by.y }, by }
}

/** How far that is of all it can go, from 0 to 1 on each side. The first px are seen best. */
export function stickPlace({ x, y }: Point): Point {
  const far = Math.hypot(x, y)
  if (far === 0) return { x: 0, y: 0 }
  const part = Math.sqrt(Math.min(1, far / STICK.to)) / far
  return { x: x * part, y: y * part }
}

/** How fast it scrolls with the stick pushed so far, in px in a ms. */
export function stickSpeed(far: number): number {
  const part = Math.min(1, (Math.abs(far) - STICK.from) / (STICK.to - STICK.from))
  if (part <= 0) return 0
  // Gently at first, where the person reads along.
  return Math.sign(far) * (STICK_SPEED.from + part ** 2 * (STICK_SPEED.to - STICK_SPEED.from))
}

/** Goes on by itself, slower and slower. */
function coast(scroll: (x: number, y: number) => void) {
  let frame: number | undefined
  return {
    goes: () => frame !== undefined,
    start(speed: Point) {
      if (Math.hypot(speed.x, speed.y) < START) return
      let { x, y } = speed
      let before = performance.now()
      const go = (now: number) => {
        const ms = Math.max(0, now - before)
        before = now
        scroll(x * ms, y * ms)
        const fade = Math.exp(-ms / FADE_MS)
        x *= fade
        y *= fade
        frame = Math.hypot(x, y) < SLOW ? undefined : requestAnimationFrame(go)
      }
      frame = requestAnimationFrame(go)
    },
    stop() {
      if (frame !== undefined) cancelAnimationFrame(frame)
      frame = undefined
    },
  }
}

/** Nothing for so long: two fingers on a trackpad have left it, which an iPad does not say. */
const GONE_MS = 40
/** A wheel that clicks says less than that, and stays where it is. */
const LEAST_STEPS = 4

/** The same for a trackpad whose scrolling ends with the fingers, as an iPad tells it to a page. */
export function glideAlone(scroll: (x: number, y: number) => void) {
  const on = coast(scroll)
  let steps: Step[] = []
  let timer: ReturnType<typeof setTimeout> | undefined
  const stop = () => {
    clearTimeout(timer)
    on.stop()
    steps = []
  }
  return {
    by(x: number, y: number) {
      on.stop()
      clearTimeout(timer)
      steps = [...steps.slice(-20), { x, y, at: performance.now() }]
      scroll(x, y)
      timer = setTimeout(() => {
        const last = steps.at(-1)!.at
        const isSwipe = steps.filter(({ at }) => last - at <= LAST_MS).length >= LEAST_STEPS
        // Fingers that brake and rest there are not to be gone: only the very last counts.
        const speed = speedOf(steps.slice(-LEAST_STEPS), last)
        steps = []
        if (isSwipe) on.start(speed)
      }, GONE_MS)
    },
    stop,
  }
}

/** Scrolling that goes on for a while after the fingers have left. */
export function glide(scroll: (x: number, y: number) => void) {
  const on = coast(scroll)
  let steps: Step[] = []
  let leftAt = 0
  const stop = () => {
    on.stop()
    steps = []
  }
  return {
    by(x: number, y: number) {
      if (on.goes()) {
        if (performance.now() - leftAt < LEAVING_MS) return
        // It has stayed, and scrolls by itself.
        stop()
      }
      steps = [...steps.slice(-20), { x, y, at: performance.now() }]
      scroll(x, y)
    },
    /** The fingers have left. */
    leave() {
      // After the first of two it goes on already.
      if (steps.length === 0) return
      leftAt = performance.now()
      const speed = speedOf(steps, leftAt)
      stop()
      on.start(speed)
    },
    stop,
  }
}
