/** How wide each button is that a swipe brings out from behind a row. */
export const BUTTON = 76
/** Pixels in a millisecond from which on the way a finger goes says more than where it is. */
const FLICK = 0.3
/** The share of the row from which on letting go does what its last button does. */
const FULL = 0.55

export type Behind = {
  buttons: number
  /** Whether a swipe all the way does what the last button does. */
  goesFull: boolean
  /** Of the row. */
  width: number
}

/** How far the row is aside when a finger has pulled it so far to the left. */
export function followed(pulled: number, { buttons, goesFull }: Pick<Behind, "buttons" | "goesFull">): number {
  const most = buttons * BUTTON
  if (pulled <= 0) return 0
  return goesFull || pulled <= most ? pulled : most + (pulled - most) / 4
}

/** Whether letting go there does what the last button does. */
export const isFull = (aside: number, { goesFull, width }: Behind): boolean => goesFull && aside > width * FULL

/** Where a row comes to rest that is let go. `speed`: to the left. */
export function restOf(aside: number, speed: number, behind: Behind): "shut" | "open" | "full" {
  if (speed < -FLICK) return "shut"
  if (isFull(aside, behind)) return "full"
  return speed > FLICK || aside > (behind.buttons * BUTTON) / 2 ? "open" : "shut"
}
