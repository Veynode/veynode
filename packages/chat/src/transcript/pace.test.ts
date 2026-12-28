import { expect, test } from "bun:test"

import { along, goingOn, pace, speedAt } from "./pace"

test("a glide goes on as fast as the one before it, comes to rest and never goes back", () => {
  for (const speed of [0, 0.5, 1, 2.5]) {
    const curve = goingOn(speed)
    expect(speedAt(curve, 0.002)).toBeCloseTo(speed, 1)
    expect(speedAt(curve, 0.998)).toBeCloseTo(0, 1)
    const way = Array.from({ length: 51 }, (_, i) => along(curve, i / 50))
    expect(way.every((y, i) => i === 0 || (y >= way[i - 1]! && y <= 1))).toBe(true)
  }
})

test("lines that follow each other get glides that reach the next one, one by itself does not", () => {
  const lines = pace(260)
  expect(lines.next(0)).toBeUndefined()
  expect(lines.next(400)).toBe(640)
  expect(lines.next(450)).toBeCloseTo(416)
  expect(lines.next(500)).toBeCloseTo(281.6)
  expect(lines.next(550)).toBe(260)
  expect(lines.next(1700)).toBe(800)
  expect(lines.next(3000)).toBeUndefined()
  lines.rest()
  expect(lines.next(3100)).toBeUndefined()
})
