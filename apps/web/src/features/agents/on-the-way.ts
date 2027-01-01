export type Point = { x: number; y: number }
type Box = Pick<DOMRect, "left" | "right" | "top" | "bottom">

/** So far beside the straight way a hand goes, in px. */
const SLACK = 6

/**
 * Whether the pointer, which left its row at `from`, may still be on its way to the card beside it, whatever rows it
 * crosses: it is between the lines from there to the two corners of the near side.
 */
export function isOnTheWay(from: Point, now: Point, card: Box): boolean {
  const near = card.left >= from.x ? card.left : card.right
  const gone = (now.x - from.x) / (near - from.x)
  if (!(gone > 0 && gone <= 1)) return false
  const edge = (corner: number) => from.y + (corner - from.y) * gone
  return now.y >= edge(Math.min(card.top, from.y)) - SLACK && now.y <= edge(Math.max(card.bottom, from.y)) + SLACK
}
