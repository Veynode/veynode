import { expect, test } from "bun:test"

import { columnName, coveredRows, widthsOf } from "./sheet"

test("columns are named as in a spreadsheet", () => {
  expect([0, 25, 26, 51, 52, 701, 702].map(columnName)).toEqual(["A", "Z", "AA", "AZ", "BA", "ZZ", "AAA"])
})

test("a column has room for each of its numbers, however far down and narrow", () => {
  const rows = Array.from({ length: 1000 }, (_, row) => [{ text: String(10 ** Math.floor(row / 100)), isNumber: true }])
  const sheet = { rows, columns: 1, merges: [], frozen: 0, cut: false }
  expect(widthsOf({ ...sheet, widths: [] })).toEqual([10])
  expect(widthsOf({ ...sheet, widths: [3] })).toEqual([10])
})

test("merged titles do not widen a column and wide characters count once per code point", () => {
  const rows = [[{ text: "Merged heading" }], undefined, [{ text: "中文😀" }, { text: "abcdef" }]]
  const merges = [{ row: 0, column: 0, rows: 1, columns: 2 }]
  expect(widthsOf({ rows, columns: 3, widths: [undefined, 3], merges, frozen: 0, cut: false })).toEqual([6, 3, 5])
})

test("merged cells cover their whole rectangle, including overlaps, but leave unrelated rows alone", () => {
  const covered = coveredRows(
    [
      { row: 1, column: 1, rows: 2, columns: 2 },
      { row: 2, column: 2, rows: 1, columns: 3 },
    ],
    5,
  )
  expect(covered[0]).toBeUndefined()
  expect([...covered[1]!]).toEqual([0, 1, 1, 0, 0])
  expect([...covered[2]!]).toEqual([0, 1, 1, 1, 1])
  expect(covered[3]).toBeUndefined()
})
