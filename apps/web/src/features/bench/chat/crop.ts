type Size = { width: number; height: number }

/** Larger than this times its own size, a page is a few big letters: a phone's in a wide card is shown whole. */
const MOST_ENLARGED = 1.5
/** The agent's hand is at least so far from the edges, in px of the page. */
const AROUND = 48

/**
 * How a page is drawn in the room of its card. One that is higher than the room fills its width, and only a part of its
 * height is seen; any other is there as a whole. `seen`: how much of its height, in its own px.
 */
export function cropOf(page: Size, room: Size): { scale: number; seen: number } {
  const wide = room.width / page.width
  const whole = Math.min(wide, room.height / page.height)
  const scale = wide > MOST_ENLARGED ? whole : wide
  // One wider than the room would be cut at the sides: it is as wide as the room in any case.
  return { scale, seen: Math.min(page.height, room.height / scale) }
}

/** Where the part that is seen begins, so that `y` is in it: where it was, if that will do. */
export function topFor(y: number, before: number, height: number, seen: number): number {
  const around = Math.min(AROUND, seen / 3)
  const isIn = y >= before + around && y <= before + seen - around
  return Math.max(0, Math.min(isIn ? before : y - seen / 2, height - seen))
}
