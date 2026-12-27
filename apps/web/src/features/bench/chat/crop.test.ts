import { expect, test } from "bun:test"

import { cropOf, topFor } from "./crop"

const room = { width: 768, height: 480 }

test("a page higher than the card fills its width, and a phone's in a wide card is shown whole", () => {
  const beside = cropOf({ width: 540, height: 830 }, room)
  expect(beside.scale).toBeCloseTo(768 / 540)
  expect(beside.seen).toBeCloseTo(337.5)
  expect(cropOf({ width: 390, height: 844 }, room)).toEqual({ scale: 480 / 844, seen: 844 })
  expect(cropOf({ width: 390, height: 700 }, { width: 343, height: 214 }).scale).toBeCloseTo(343 / 390)
  expect(cropOf({ width: 1600, height: 800 }, room)).toEqual({ scale: 0.48, seen: 800 })
})

test("the part that is seen moves only when the agent's hand leaves it, and never past the page", () => {
  expect(topFor(200, 0, 830, 340)).toBe(0)
  expect(topFor(500, 0, 830, 340)).toBe(330)
  expect(topFor(520, 330, 830, 340)).toBe(330)
  expect(topFor(820, 330, 830, 340)).toBe(490)
  expect(topFor(10, 490, 830, 340)).toBe(0)
  expect(topFor(400, 0, 830, 830)).toBe(0)
})
