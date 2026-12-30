import { expect, test } from "bun:test"

import { erasedAt, keptOut, mentionsIn } from "./mentions"

const found = (text: string, ...names: string[]) =>
  mentionsIn(
    text,
    names.map((name) => ({ name })),
  ).map(({ from, to }) => text.slice(from, to))

test("names and paths are found where they stand, and what only looks like one is not", () => {
  expect(found("See @src/a.ts, @fix the header and @Terminal 2.", "Terminal", "Terminal 2", "Fix the header")).toEqual([
    "@src/a.ts",
    "@fix the header",
    "@Terminal 2",
  ])
  expect(found('Move @"my notes/a b.md" to @docs/ or @package.json')).toEqual([
    '@"my notes/a b.md"',
    "@docs/",
    "@package.json",
  ])
  expect(found("Use @veynode/ui, ask @jayden or a@b.ts, @Terminal")).toEqual([])
})

test("a name is erased as a whole, from its end, its start and within", () => {
  const found = [{ from: 3, to: 9 }]
  const erases = (key: string) => [2, 3, 5, 9, 10].filter((caret) => erasedAt(found, caret, key))
  expect(erases("Backspace")).toEqual([5, 9])
  expect(erases("Delete")).toEqual([3, 5])
  expect(erases("a")).toEqual([])
})

test("the caret stays out of a name: a step goes past it, a click to the nearer end", () => {
  const names = [{ from: 3, to: 9 }]
  const at = (start: number, end = start, words = "w") => ({ words, start, end })
  const caret = (now: number, last?: number) => keptOut(names, at(now), last === undefined ? undefined : at(last)).start
  expect([caret(4, 3), caret(8, 9)]).toEqual([9, 3])
  // A click far inside, from either end.
  expect([caret(8, 3), caret(4, 9)]).toEqual([9, 3])
  expect([caret(4), caret(8), caret(3), caret(9), caret(12)]).toEqual([3, 9, 3, 9, 12])
  // What was selected in other words says nothing of a step.
  expect(keptOut(names, at(4), at(3, 3, "other")).start).toBe(3)
  // A selection grows over the name and shrinks past it.
  expect(keptOut(names, at(8, 12), at(9, 12))).toEqual({ start: 3, end: 12 })
  expect(keptOut(names, at(4, 12), at(3, 12))).toEqual({ start: 9, end: 12 })
  // Typed into being around a caret that has not moved.
  expect(keptOut(names, at(4), at(4))).toEqual({ start: 4, end: 4 })
})
