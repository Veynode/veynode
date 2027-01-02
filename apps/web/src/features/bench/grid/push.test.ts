import { expect, test } from "bun:test"

import { easingFrom, sideOf, speedOf } from "./push"

test("a card goes out when it is pushed far or flicked, and not when it is flicked back", () => {
  expect(sideOf(60, 0, 170)).toBe(0)
  expect(sideOf(-100, 0, 170)).toBe(-1)
  expect(sideOf(30, 0.8, 170)).toBe(1)
  expect(sideOf(120, -0.8, 170)).toBe(0)
  expect(sideOf(-30, 0.8, 170)).toBe(0)
})

test("a finger that rested before it lifted has no speed", () => {
  const speed = speedOf(0, 0)
  speed.move(16, 16)
  expect(speed.now(20)).toBeGreaterThan(0.5)
  expect(speed.now(200)).toBe(0)
})

test("the way begins as fast as the finger was, also away from its end", () => {
  expect(easingFrom(0.5, 100, 300)).toBe("cubic-bezier(0.25, 0.375, 0.3, 1)")
  expect(easingFrom(-0.1, 100, 300)).toBe("cubic-bezier(0.25, -0.075, 0.3, 1)")
  expect(easingFrom(1, 0, 300)).toBe("cubic-bezier(0.25, 0.000, 0.3, 1)")
})
