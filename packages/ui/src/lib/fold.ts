/** The halves of a screen that is folded halfway, side by side. `styles/fold.css` asks the same. */
export const BOOK = "(horizontal-viewport-segments: 2) and (width >= 744px)"
/** One over the other, as a laptop's. */
export const LAPTOP = "(vertical-viewport-segments: 2)"

type Half = Pick<DOMRect, "x" | "y" | "width" | "height">

/** The parts of the page that the fold divides. Few browsers tell them, and flat it is one. */
export function halves(): readonly Half[] {
  const { viewport } = window as Window & { viewport?: { segments?: readonly DOMRect[] | null } }
  const segments = viewport?.segments ?? []
  return segments.length === 2 ? segments : []
}

/** The one with this point in it. */
export const halfAt = (at: { x: number; y: number } | undefined, all: readonly Half[]): Half | undefined =>
  at && all.find(({ x, y, width, height }) => at.x >= x && at.x < x + width && at.y >= y && at.y < y + height)
