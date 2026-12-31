import { expect, test } from "bun:test"

import { movedLine } from "./line-places"

test("a line is found again after others came or went before it", () => {
  const before = ["a", "b", "c", "d"]
  expect(movedLine(before, ["new", "new", "a", "b", "c", "d"], 2)).toBe(4)
  expect(movedLine(before, ["c", "d"], 2)).toBe(0)
  expect(movedLine(before, ["a", "b", "c", "d", "e"], 1)).toBe(1)
  // Changed itself, it is where it was.
  expect(movedLine(before, ["a", "B", "c", "d"], 1)).toBe(1)
})
