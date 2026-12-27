import { expect, test } from "bun:test"

import { brokenAddress, joined, type Row, type Span, widerSpan, wordAt, wordSpan } from "./spans"

const word = (text: string, at: number) => {
  const found = wordAt(text, at)
  return found && text.slice(found.start, found.end)
}

/** A row that ends with `\` goes on in the next. */
const rowsOf = (...texts: string[]): Row[] =>
  texts.map((text, row) => ({ row, text: text.replace(/\\$/, ""), wraps: text.endsWith("\\") }))

const textOf = (rows: Row[], span: Span | undefined) =>
  span &&
  rows
    .slice(span.from.row, span.to.row + 1)
    .map(({ text }, at, { length }) =>
      text.slice(at === 0 ? span.from.at : 0, at === length - 1 ? span.to.at : undefined),
    )
    .join("/")

test("a path, an address and an option are words of their own", () => {
  const line = "open ~/a-b/c.ts:12 --at=https://x.dev/?q=1 (done)"
  expect(word(line, 9)).toBe("~/a-b/c.ts:12")
  expect(word(line, 30)).toBe("--at=https://x.dev/?q=1")
  expect(word(line, 45)).toBe("done")
})

test("a finger on either edge of a word is on it, one on blanks is on none", () => {
  expect(word("  one  two", 2)).toBe("one")
  expect(word("  one  two", 5)).toBe("one")
  expect(word("  one   two", 6)).toBeUndefined()
  expect(word("", 0)).toBeUndefined()
})

test("the end of a sentence is not in the word", () => {
  expect(word("see https://x.dev/a.", 8)).toBe("https://x.dev/a")
  expect(word("cd ..", 4)).toBe("..")
})

test("a word goes on in the rows its line was wrapped to, from wherever it is held", () => {
  const rows = rowsOf("see https://x.dev/\\", "a/long/path/that/g\\", "oes/on now", "other")
  for (const at of [
    { row: 0, at: 8 },
    { row: 1, at: 0 },
    { row: 2, at: 3 },
  ])
    expect(textOf(rows, wordSpan(rows, at, 80))).toBe("https://x.dev//a/long/path/that/g/oes/on")
  expect(textOf(rows, wordSpan(rows, { row: 3, at: 1 }, 80))).toBe("other")
})

test("it widens to the line, to what stands around it, and then to all", () => {
  const rows = rowsOf("$ build  ", "", "  error: a\\", "bc", "    at x.ts   ", "", "$ ")
  const line = widerSpan(rows, wordSpan(rows, { row: 3, at: 1 }, 80)!, 7)!
  expect(textOf(rows, line)).toBe("error: a/bc")
  const block = widerSpan(rows, line, 7)!
  expect(textOf(rows, block)).toBe("error: a/bc/    at x.ts")
  expect(widerSpan(rows, block, 7)).toBeUndefined()
})

test("what goes on in rows that are not drawn is not taken for the whole", () => {
  const rows = rowsOf("one", "two").map((one) => ({ ...one, row: one.row + 5 }))
  const line = { from: { row: 0, at: 0 }, to: { row: 0, at: 3 } }
  expect(widerSpan(rows, line, 7)).toBeUndefined()
  expect(widerSpan([{ ...rows[0]!, row: 0 }, rows[1]!], line, 7)).toBeUndefined()
})

test("an address that a program broke at the edge is one, from whichever row", () => {
  const rows = rowsOf("Go to https://x.dev/a", "  bcdefghijklmnopqrs", "  tuv   ", "", "  done")
  for (const row of [0, 1, 2]) {
    const span = wordSpan(rows, { row, at: 8 }, 21)!
    expect(joined(rows, span)).toBe("https://x.dev/abcdefghijklmnopqrstuv")
  }
  expect(textOf(rows, wordSpan(rows, { row: 0, at: 1 }, 21))).toBe("Go")
})

test("what only stands under an address is not a part of it", () => {
  expect(brokenAddress(rowsOf("https://x.dev/a", "next"), 0, 21)).toBeUndefined()
  expect(brokenAddress(rowsOf("https://x.dev/abcdefg", "and more"), 0, 21)).toBeUndefined()
  expect(brokenAddress(rowsOf("a line that is as wid", "next"), 1, 21)).toBeUndefined()
})
