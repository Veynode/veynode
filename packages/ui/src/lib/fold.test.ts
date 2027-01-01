import { expect, test } from "bun:test"

import { halfAt } from "./fold"

test("a press on the fold belongs to one half, and on a flat screen to none", () => {
  const left = { x: 0, y: 0, width: 475.5, height: 669 }
  const right = { x: 475.5, y: 0, width: 475.5, height: 669 }
  expect(halfAt({ x: 475, y: 300 }, [left, right])).toBe(left)
  expect(halfAt({ x: 475.5, y: 300 }, [left, right])).toBe(right)
  expect(halfAt({ x: 100, y: 300 }, [])).toBeUndefined()
  expect(halfAt(undefined, [left, right])).toBeUndefined()
})
