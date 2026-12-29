import { expect, test } from "bun:test"

import { BUTTON, followed, isFull, restOf } from "./swipe"

const both = { buttons: 2, goesFull: true, width: 370 }
const pinOnly = { buttons: 1, goesFull: false, width: 370 }

test("a row follows the finger, never to the right, and resists past buttons that a full swipe does not press", () => {
  expect(followed(-30, both)).toBe(0)
  expect(followed(300, both)).toBe(300)
  expect(followed(BUTTON, pinOnly)).toBe(BUTTON)
  expect(followed(BUTTON + 100, pinOnly)).toBe(BUTTON + 25)
})

test("a slow finger leaves the row at the nearer end, a quick one where it was going", () => {
  expect(restOf(BUTTON - 1, 0, both)).toBe("shut")
  expect(restOf(BUTTON + 1, 0, both)).toBe("open")
  expect(restOf(20, 1, both)).toBe("open")
  expect(restOf(BUTTON * 2, -1, both)).toBe("shut")
})

test("only a long pull is a full swipe: not a flick, not one on its way back, not without the button for it", () => {
  expect(restOf(150, 3, both)).toBe("open")
  expect(restOf(250, 0, both)).toBe("full")
  expect(restOf(250, -1, both)).toBe("shut")
  expect(isFull(300, pinOnly)).toBe(false)
  expect(restOf(300, 0, pinOnly)).toBe("open")
})
