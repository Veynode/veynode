import { expect, test } from "bun:test"

import { isOnTheWay } from "./on-the-way"

const card = { left: 300, right: 600, top: 100, bottom: 400 }

test("a pointer that goes to the card beside its row crosses other rows", () => {
  const from = { x: 200, y: 110 }
  expect(isOnTheWay(from, { x: 250, y: 200 }, card)).toBe(true)
  expect(isOnTheWay(from, { x: 295, y: 110 }, card)).toBe(true)
  // Down the list, and away from the card.
  expect(isOnTheWay(from, { x: 202, y: 150 }, card)).toBe(false)
  expect(isOnTheWay(from, { x: 200, y: 150 }, card)).toBe(false)
  expect(isOnTheWay(from, { x: 150, y: 150 }, card)).toBe(false)
  // Above it.
  expect(isOnTheWay(from, { x: 250, y: 60 }, card)).toBe(false)
})

test("the card may be on the left", () => {
  const from = { x: 700, y: 110 }
  expect(isOnTheWay(from, { x: 650, y: 200 }, card)).toBe(true)
  expect(isOnTheWay(from, { x: 750, y: 200 }, card)).toBe(false)
})
