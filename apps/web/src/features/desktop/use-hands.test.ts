import { expect, test } from "bun:test"

import { placeOn } from "./use-hands"

const canvas = { getBoundingClientRect: () => ({ left: 100, top: 100, width: 800, height: 500 }) } as HTMLCanvasElement
const size = { width: 800, height: 500 }

test("what is dragged out at the top of a Mac's screen stays off its menu bar, which would open Mission Control", () => {
  const tab = { x: 500, y: 20 }
  expect(placeOn(canvas, size, tab, false)).toEqual({ x: 0.5, y: 0 })
  expect(placeOn(canvas, size, tab, true).y).toBeGreaterThan(0.04)
  // On the picture it is where the mouse is, up to its edges.
  expect(placeOn(canvas, size, { x: 500, y: 100 }, true)).toEqual({ x: 0.5, y: 0 })
  expect(placeOn(canvas, size, { x: 950, y: 700 }, true)).toEqual({ x: 1, y: 1 })
})
