/** Pixels in a millisecond from which on the way a finger goes says more than where it is. */
const FLICK = 0.3
/** The share of its width from which on a card that is let go is closed. */
const ENOUGH = 0.5
/** A finger that has rested for so long before it lifts was not going anywhere. */
const RESTED_MS = 80

/** How fast a finger goes, to the right, in px a millisecond. */
export function speedOf(x: number, at: number) {
  let last = { x, at }
  let speed = 0
  return {
    move(x: number, at: number) {
      if (at <= last.at) return
      speed = 0.7 * ((x - last.x) / (at - last.at)) + 0.3 * speed
      last = { x, at }
    },
    now: (at: number) => (at - last.at > RESTED_MS ? 0 : speed),
  }
}

/** To which side a card goes out that is let go `x` px aside, or 0 when it comes back. */
export function sideOf(x: number, speed: number, width: number): -1 | 0 | 1 {
  const side = x < 0 ? -1 : 1
  const outwards = speed * side
  if (outwards < -FLICK) return 0
  return outwards > FLICK || Math.abs(x) > width * ENOUGH ? side : 0
}

/**
 * A curve that sets off as fast as the finger was, so that nothing is felt as it lets go, and comes to rest gently.
 * `speed`: towards the end of the way, or less than 0 away from it; then it goes on a little before it turns.
 */
export function easingFrom(speed: number, way: number, ms: number): string {
  const slope = way < 1 ? 0 : Math.min(4, Math.max(-1.5, (speed * ms) / way))
  return `cubic-bezier(0.25, ${(0.25 * slope).toFixed(3)}, 0.3, 1)`
}

/** In ms: a card that is thrown out is as fast as it was thrown. */
export const outMs = (speed: number, way: number): number =>
  Math.round(Math.min(300, Math.max(140, (way / Math.max(speed, 0.1)) * 1.3)))
