import { expect, test } from "bun:test"

import { carried, colourer } from "./carried-colours"
import type { Coloured } from "./coloured"

const tokens = [
  { content: "const", color: "red" },
  { content: " a", color: "blue" },
]

test("what is typed looks as the letter before it, and the rest of the line stays as it was", () => {
  expect(carried(tokens, "consts a")).toEqual([
    { content: "const", color: "red" },
    { content: "s", color: "red" },
    { content: " a", color: "blue" },
  ])
  expect(carried(tokens, "con a")).toEqual([
    { content: "con", color: "red" },
    { content: " a", color: "blue" },
  ])
  expect(carried(tokens, "xyz")).toBeUndefined()
})

test("the lines after a new one keep their colours", () => {
  // Three lines of one piece each, every one in a colour of its own.
  const coloured: Coloured = {
    text: "a\nb\nb",
    looks: [{ color: "1" }, { color: "2" }, { color: "3" }],
    starts: Uint32Array.of(0, 2, 4),
    upTo: Uint32Array.of(1, 2, 3),
    pieces: Uint32Array.of(1, 0, 3, 1, 5, 2),
  }
  const of = colourer(coloured, ["a", "b", "b"], ["a", "x", "y", "b", "b"])
  expect([0, 1, 2, 3, 4].map((line) => of(line)?.[0]?.color)).toEqual(["1", undefined, undefined, "2", "3"])
})

test("what Return moves down from the end of a line keeps its colours", () => {
  const coloured: Coloured = {
    text: "  run(a, b)",
    looks: [{ color: "1" }, { color: "2" }],
    starts: Uint32Array.of(0),
    upTo: Uint32Array.of(2),
    pieces: Uint32Array.of(9, 0, 11, 1),
  }
  const of = colourer(coloured, ["  run(a, b)"], ["  run(a,", "  b)"])
  expect(of(1)).toEqual([{ content: "  " }, { content: "b)", color: "2" }])
})

test("an emoji typed beside another is not cut in half", () => {
  const colours = carried([{ content: "x = 😀", color: "1" }], "x = 😂😀")!
  expect(colours.map(({ content }) => content)).toEqual(["x = ", "😂", "😀"])
})

test("cached colours follow the source line and never replace edits on it", () => {
  const coloured: Coloured = {
    text: "one\ntwo",
    looks: [{ color: "red" }, { color: "blue" }],
    starts: Uint32Array.of(0, 4),
    upTo: Uint32Array.of(1, 2),
    pieces: Uint32Array.of(3, 0, 7, 1),
  }
  const lines = ["one", "two"]
  const original = colourer(coloured, lines, lines)
  const previous = new Map([[1, original(1)!]])
  const shifted = colourer(coloured, lines, ["extra", ...lines])
  const visible = { previous, drawn: new Map() }
  expect(shifted(2, visible)).toBe(previous.get(1))
  const edited = colourer(coloured, lines, ["one", "two!"])
  expect(
    edited(1, visible)
      ?.map((token) => token.content)
      .join(""),
  ).toBe("two!")
})
