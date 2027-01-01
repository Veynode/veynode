import { GhosttyCore } from "@wterm/ghostty"
import { expect, test } from "bun:test"

import { idsOf, tellMovedRows } from "./moved-rows"

/** Each row is a letter, a blank one a space. The new ids are from 100 on. */
function idsFor(before: string, after: string): number[] {
  const keys = (rows: string) => [...rows].map((row) => row.charCodeAt(0))
  let last = 99
  return idsOf({ keys: keys(before), ids: keys(before).map((_, row) => row) }, keys(after), () => ++last)
}

test("rows keep their ids as they move, with the blank ones between them, and a footer stays", () => {
  expect(idsFor("a b c d|>", " b c de|>")).toEqual([1, 2, 3, 4, 5, 6, 100, 7, 8])
  expect(idsFor("abc  d|>", "xyabc |>")).toEqual([100, 101, 0, 1, 2, 3, 6, 7])
})

test("only a row with something else in it gets another id", () => {
  expect(idsFor("ab cd", "ab cd")).toEqual([0, 1, 2, 3, 4])
  expect(idsFor("ab cd", "aX cd")).toEqual([0, 100, 2, 3, 4])
})

test("no two rows have one id", () => {
  for (const [before, after] of [
    ["a", "aaaa"],
    ["ab ab ", "b abb "],
    ["   a", "a   "],
  ] as const)
    expect(new Set(idsFor(before, after)).size).toBe(after.length)
})

test("cursor moves preserve the row ids and a later edit only replaces the changed row", async () => {
  const terminal = await GhosttyCore.load({ wasmPath: import.meta.resolve("@wterm/ghostty/ghostty-vt.wasm") })
  terminal.init(20, 3)
  const core: Parameters<typeof tellMovedRows>[0] = terminal
  tellMovedRows(core)
  const draw = (text: string) => {
    terminal.writeString(text)
    const ids = Array.from({ length: terminal.getRows() }, (_, row) => core.getRowId!(row))
    terminal.clearDirty()
    return ids
  }
  try {
    const first = draw("one\r\ntwo\r\nthree")
    expect(draw("\x1b[2;1H")).toEqual(first)
    const next = draw("T")
    expect(next[1]).not.toBe(first[1])
    expect(next[0]).toBe(first[0])
    expect(next[2]).toBe(first[2])
    expect(draw("\x1b[3;1H\n").slice(0, 2)).toEqual(next.slice(1))
  } finally {
    terminal.dispose()
  }
})
