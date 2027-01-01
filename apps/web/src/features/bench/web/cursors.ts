import { ARROW, type Shape } from "../../../shell/pad/Pointer"

const drawn = (inner: string, hotX: number, hotY: number): Shape => ({
  url: `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 16 16" stroke-linejoin="round" stroke-linecap="round">${inner}</svg>`,
  )}`,
  ...{ width: 32, height: 32, hotX, hotY },
})
/** A line that is seen on any ground: black, with white around it. */
const line = (d: string) =>
  `<path d="${d}" fill="none" stroke="#fff" stroke-width="3"/><path d="${d}" fill="none" stroke="#000" stroke-width="1.2"/>`

const HAND = drawn(
  '<path d="M5 8.6V2.3a1.2 1.2 0 0 1 2.4 0V6.3a1.1 1.1 0 0 1 2.1.1 1.1 1.1 0 0 1 2.1.5 1 1 0 0 1 1.9.5v3.1c0 2.6-1.6 4.4-4.1 4.4-2 0-3.1-.8-4-2.3L2.7 9.3a1.1 1.1 0 0 1 1.8-1.2z" fill="#000" stroke="#fff"/>',
  12,
  3,
)
const TEXT = drawn(line("M6 2.5q2 0 2 1.5v8q0 1.5-2 1.5M10 2.5q-2 0-2 1.5M10 13.5q-2 0-2-1.5"), 16, 16)
const ACROSS = drawn(line("M2 8h12M4.5 5.5 2 8l2.5 2.5M11.5 5.5 14 8l-2.5 2.5"), 16, 16)
const UPRIGHT = drawn(line("M8 2v12M5.5 4.5 8 2l2.5 2.5M5.5 11.5 8 14l2.5-2.5"), 16, 16)

const SHAPES: Partial<Record<string, Shape>> = {
  none: null,
  ...{ pointer: HAND, grab: HAND, grabbing: HAND },
  text: TEXT,
  ...{ "col-resize": ACROSS, "ew-resize": ACROSS, "e-resize": ACROSS, "w-resize": ACROSS },
  ...{ "row-resize": UPRIGHT, "ns-resize": UPRIGHT, "n-resize": UPRIGHT, "s-resize": UPRIGHT },
}

/** The pointer for a `cursor` of CSS. A picture of the page's own is not fetched: then it is what stands after it. */
export function shapeOf(cursor: string | undefined): Shape {
  const name = cursor?.split(",").at(-1)?.trim() ?? ""
  const shape = SHAPES[name]
  return shape === undefined ? ARROW : shape
}
