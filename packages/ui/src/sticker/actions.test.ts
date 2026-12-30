import { expect, test } from "bun:test"

import { mouseTrail } from "./actions"

test("only a mouse that has gone elsewhere has moved, not one that something came to lie under", () => {
  const moved = mouseTrail()
  const at = (clientX: number, clientY: number) => moved({ clientX, clientY })
  expect(at(10, 10)).toBe(false)
  expect(at(10, 10)).toBe(false)
  expect(at(10, 12)).toBe(true)
  expect(at(10, 12)).toBe(false)
})
