import { expect, test } from "bun:test"

import { firstFrom, linesOf, placesInFile, startOfLine, wholeLines } from "./places"

const FILE = linesOf("const a = 1\r\n\tlet  Const = a, const2\n\nÉté const\n")

test("finds each place of a file with its line, whatever its capitals, and with the spaces that are typed", () => {
  expect(placesInFile(FILE, "const").places).toEqual([
    { line: 1, from: 0, to: 5, nth: 0 },
    { line: 2, from: 6, to: 11, nth: 0 },
    { line: 2, from: 17, to: 22, nth: 1 },
    { line: 4, from: 4, to: 9, nth: 0 },
  ])
  expect(placesInFile(FILE, "let  const").places).toEqual([{ line: 2, from: 1, to: 11, nth: 0 }])
  expect(placesInFile(FILE, "let const").places).toEqual([])
  expect(placesInFile(FILE, "").places).toEqual([])
})

test("says that there are more than it counts", () => {
  const { places, more } = placesInFile(["a".repeat(3000)], "a")
  expect([places.length, more]).toEqual([1000, true])
  const many = placesInFile(
    Array.from({ length: 12_000 }, () => "a"),
    "a",
  )
  expect([many.places.at(-1)?.line, many.more]).toEqual([10_001, true])
})

test("begins at the first place from where the reader is, or at the first of all after the last", () => {
  const { places } = placesInFile(FILE, "const")
  expect(firstFrom(places, { line: 2, from: 7 })).toBe(2)
  expect(firstFrom(places, { line: 3, from: 0 })).toBe(3)
  expect(firstFrom(places, { line: 5, from: 0 })).toBe(0)
})

test("exactly the per-line limit still lets the next line be searched", () => {
  const { places, more } = placesInFile(["x".repeat(1000), "x"], "x")
  expect(more).toBe(false)
  expect(places.at(-1)).toEqual({ line: 2, from: 0, to: 1, nth: 0 })
  expect(firstFrom(places, { line: 1, from: 999 })).toBe(999)
  expect(firstFrom(places, { line: 1, from: 1000 })).toBe(1000)
  expect(firstFrom(places, { line: 2, from: 1 })).toBe(0)
})

test("line offsets keep both characters of CRLF and stop at the end of a shortened file", () => {
  const text = "a\r\n😀\n\nend"
  expect([1, 2, 3, 4, 5].map((line) => startOfLine(text, line))).toEqual([0, 3, 6, 7, 10])
})

test("whole lines keep empty lines and normalize only CRLF, including a selected final empty line", () => {
  const text = "one\r\ntwo\rthree\r\n\nfour\n"
  expect(wholeLines(text, [2, 4])).toBe("two\rthree\n\nfour")
  expect(wholeLines(text, [4, 5])).toBe("four\n")
})
