/** As in CSS: the two inner points of a curve from 0,0 to 1,1. */
export type Curve = readonly [x1: number, y1: number, x2: number, y2: number]

/** So long after the last line another one is the first of its own. */
const REST_MS = 1200
/** A glide takes so many times as long as the next line is away, so that it is still on its way then. */
const AHEAD = 1.6
const LONGEST_MS = 800

const at = (t: number, a: number, b: number) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3

/** How far along it is at `x`, both from 0 to 1. */
export function along([x1, y1, x2, y2]: Curve, x: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  let low = 0
  let high = 1
  for (let i = 0; i < 24; i++) {
    const t = (low + high) / 2
    if (at(t, x1, x2) < x) low = t
    else high = t
  }
  return at(low, y1, y2)
}

/** How fast it is at `x`: 1 is as fast as a straight line. */
export function speedAt(curve: Curve, x: number): number {
  const d = 0.001
  return x <= 0 || x >= 1 ? 0 : (along(curve, x + d) - along(curve, x - d)) / (2 * d)
}

/** It begins at a speed, of which 1 is that of a straight line, and comes to rest. It never goes too far. */
export const goingOn = (speed: number): Curve => [1 / 3, Math.min(1, Math.max(0, speed / 3)), 2 / 3, 1]

/**
 * How long the lines of an answer that is being written are apart. `next` is told of each one, and says how long the
 * glide takes that makes room for it: until a little after the next one is there, so the talk goes up steadily and does
 * not stop at each. Undefined for one that comes by itself.
 */
export function pace(shortest: number) {
  let last: number | undefined
  let apart: number | undefined
  return {
    next(now: number): number | undefined {
      const since = last === undefined ? Number.POSITIVE_INFINITY : now - last
      last = now
      if (since > REST_MS) {
        apart = undefined
        return undefined
      }
      apart = apart === undefined ? since : apart * 0.6 + since * 0.4
      return Math.max(shortest, Math.min(LONGEST_MS, apart * AHEAD))
    },
    /** What comes next is the first. */
    rest() {
      last = undefined
    },
  }
}
