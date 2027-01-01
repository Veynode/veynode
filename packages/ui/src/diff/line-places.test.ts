import { expect, test } from "bun:test"

import { lineAt, movedLine } from "./line-places"

test("a line is found again after others came or went before it", () => {
  const before = ["a", "b", "c", "d"]
  expect(movedLine(before, ["new", "new", "a", "b", "c", "d"], 2)).toBe(4)
  expect(movedLine(before, ["c", "d"], 2)).toBe(0)
  expect(movedLine(before, ["a", "b", "c", "d", "e"], 1)).toBe(1)
  // Changed itself, it is where it was.
  expect(movedLine(before, ["a", "B", "c", "d"], 1)).toBe(1)
})

test("a caret on a line break stays on that line, including empty lines and the final newline", () => {
  // An emoji, an empty line, then a letter and a final empty line.
  const starts = new Uint32Array([0, 3, 4, 6, 7])
  expect(Array.from({ length: 7 }, (_, i) => lineAt(starts, i))).toEqual([0, 0, 0, 1, 2, 2, 3])
})
