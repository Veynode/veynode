import { expect, test } from "bun:test"

import { pulls, restOf } from "./pull-up"

test("a sheet let go of rests where it is nearer to, and a flick sends it on", () => {
  expect(restOf(500, 0, 400, 800)).toBe("low")
  expect(restOf(700, 0, 400, 800)).toBe("high")
  expect(restOf(450, 0.8, 400, 800)).toBe("high")
  expect(restOf(750, -0.8, 400, 800)).toBe("low")
})

test("a finger pulls a sheet up from half, and down only from the top of its list", () => {
  expect(pulls({ x: 0, y: -3 }, false, true)).toBe(true)
  expect(pulls({ x: 0, y: 3 }, false, true)).toBe(false) // swiped away
  expect(pulls({ x: 0, y: 3 }, true, true)).toBe(true)
  expect(pulls({ x: 0, y: 3 }, true, false)).toBe(false) // the list scrolls
  expect(pulls({ x: 0, y: -3 }, true, true)).toBe(false)
  expect(pulls({ x: 5, y: -3 }, false, true)).toBe(false) // sideways
})
