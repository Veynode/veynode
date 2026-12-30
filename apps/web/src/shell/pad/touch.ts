import { EARLY_MS, type Finger, HOLD_MS, kindOfTwo, ROLL_PX, STILL_PX, type Way, wayOfAll } from "./trackpad"

type Point = { x: number; y: number }

type Does = {
  /** 1 left, 3 right, where the finger is. */
  click: (button: number, at: Point) => void
  /** One finger is about to scroll what is under it, or `two` are to go the same way around it. */
  over: (at: Point, two: boolean) => void
  scroll: (x: number, y: number) => void
  /** The finger has stayed: it takes what is under it along, or is a right click if it leaves from there. */
  stay: (at: Point) => void
  /** With the left button, from where it stayed. */
  drag: (at: Point) => void
  /** After `stay`, also when the finger was lost. `dragged`: the button is down. */
  leave: (dragged: boolean) => void
  /** Two fingers go the same way. */
  pan: (x: number, y: number) => void
  /** They go apart or together: they move the picture itself, and make it so many times as large, around their middle. */
  look: (x: number, y: number, by: number, middle: Point) => void
  /** Three went there and left. Without it they do nothing. */
  swipe?: ((way: Way) => void) | undefined
}

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const between = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/**
 * Fingers on a picture that is large enough to point at, as on the iPad's own apps: one clicks where it taps, scrolls,
 * and after it has stayed takes along what is under it, or is a right click. Two are for the picture, and tap for the
 * right button. Three that land together swipe, once they leave.
 */
export function touch(does: Does) {
  const fingers = new Map<number, Finger>()
  let kind: "still" | "scroll" | "stay" | "drag" | "pan" | "look" | "swipe" | "done" = "done"
  let first: Point = { x: 0, y: 0 }
  let most = 0
  let taps = false
  let landed = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  const letGo = () => {
    clearTimeout(timer)
    if (kind === "stay" || kind === "drag") does.leave(kind === "drag")
    kind = "done"
  }
  return {
    down(id: number, at: Point) {
      // One that comes later, such as the edge of the hand, is not meant.
      if (fingers.size > 0 && kind !== "still") return
      if (fingers.size > 1 && performance.now() - landed > EARLY_MS) return
      if (fingers.size === 0) {
        landed = performance.now()
        first = at
        most = 0
        taps = true
        kind = "still"
        clearTimeout(timer)
        timer = setTimeout(() => {
          taps = false
          if (kind !== "still" || most > 1) return
          kind = "stay"
          // It may have rolled a little by now, and is not to drag for that.
          for (const one of fingers.values()) one.from = one.at
          does.stay(at)
        }, HOLD_MS)
      }
      fingers.set(id, { from: at, at })
      most = Math.max(most, fingers.size)
    },
    move(id: number, at: Point) {
      const finger = fingers.get(id)
      if (!finger) return
      const before = [...fingers.values()].map((one) => one.at)
      const last = finger.at
      finger.at = at
      if (kind === "still" || kind === "stay") {
        // One that taps rolls over its tip, and is not to scroll for that.
        if (apart(finger.from, at) < (kind === "still" && most === 1 ? ROLL_PX : STILL_PX)) return
        taps = false
        if (kind === "stay") kind = "drag"
        else if (most > 2) kind = most === 3 && does.swipe ? "swipe" : "done"
        else if (most > 1) {
          const now = kindOfTwo([...fingers.values()])
          if (!now) return
          kind = now === "zoom" ? "look" : "pan"
          const [one, other] = [...fingers.values()]
          if (kind === "pan" && one && other) does.over(between(one.from, other.from), true)
        } else {
          kind = "scroll"
          does.over(finger.from, false)
        }
      }
      if (kind === "drag") return does.drag(at)
      if (kind === "scroll") return does.scroll(last.x - at.x, last.y - at.y)
      const [a, b] = [...fingers.values()].map((one) => one.at)
      if ((kind !== "look" && kind !== "pan") || !a || !b) return
      const [middle, was] = [between(a, b), between(before[0]!, before[1]!)]
      if (kind === "pan") return does.pan(middle.x - was.x, middle.y - was.y)
      const spread = apart(before[0]!, before[1]!)
      does.look(middle.x - was.x, middle.y - was.y, spread > 0 ? apart(a, b) / spread : 1, middle)
    },
    /** `lost`: the system has taken the finger for something of its own. */
    up(id: number, lost: boolean) {
      if (!fingers.has(id)) return
      if (kind === "swipe") {
        const way = lost ? undefined : wayOfAll([...fingers.values()])
        kind = "done"
        if (way) does.swipe?.(way)
      }
      fingers.delete(id)
      if (lost || most > 2) taps = false
      if (fingers.size > 0) return
      const button = kind === "stay" && !lost ? 3 : taps && kind === "still" ? (most > 1 ? 3 : 1) : undefined
      letGo()
      if (button) does.click(button, first)
    },
    /** Nobody listens to it any more. */
    end() {
      fingers.clear()
      letGo()
    },
  }
}
