import { expect, test } from "bun:test"

import { evenIn } from "./sizes"

test("a page is a little larger where its picture would have an odd number of px", () => {
  expect(evenIn(1176, 1)).toBe(1176)
  expect(evenIn(799, 1)).toBe(800)
  expect(evenIn(799, 2)).toBe(799)
  for (const sharp of [1, 1.1, 1.25, 1.5, 1.75, 2])
    for (let length = 300; length < 340; length++) {
      const even = evenIn(length, sharp)
      expect(Math.round(even * sharp) % 2).toBe(0)
      expect(even - length).toBeLessThan(8)
    }
})
