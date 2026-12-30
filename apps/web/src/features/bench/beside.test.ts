import { expect, test } from "bun:test"

import { besideOf, putBeside } from "./beside"
import { arrange, panesOf, sidesFor, splitOff } from "./split"

const tabsOf = (now: Parameters<typeof besideOf>[0]) => panesOf(now.layout).map(({ tabs, front }) => [tabs, front])

test("a new tab comes into a pane of its own, though it is among the others already", () => {
  const now = arrange(undefined, ["a", "b", "new"], "b")
  const beside = besideOf(now, 0, sidesFor(now, "", 0, { columns: 2, rows: 1 }))!
  expect(beside).toEqual({ pane: 0, side: "right" })
  expect(tabsOf(putBeside(now, "new", beside))).toEqual([
    [["a", "b"], "b"],
    [["new"], "new"],
  ])
})

test("without room for one more pane it comes into the next one", () => {
  const now = splitOff(arrange(undefined, ["a", "b"], "b"), "b", 0, "right")
  const beside = besideOf(now, 1, sidesFor(now, "", 1, { columns: 2, rows: 1 }))!
  expect(beside).toEqual({ pane: 0 })
  expect(tabsOf(putBeside(now, "new", beside))[0]).toEqual([["a", "new"], "new"])
})

test("one pane that cannot be split has nothing beside it", () => {
  const now = arrange(undefined, ["a"], "a")
  expect(besideOf(now, 0, sidesFor(now, "", 0, { columns: 1, rows: 1 }))).toBeUndefined()
})

test("a file joins what is beside the folder, and stays where it has a tab there", () => {
  const room = { columns: 3, rows: 1 }
  const now = splitOff(arrange(undefined, ["files", "a", "b"], "files"), "a", 0, "right")
  const beside = besideOf(now, 0, sidesFor(now, "", 0, room))!
  expect(beside.side).toBe("right")
  const joined = [
    [["files", "b"], "files"],
    [["a", "new"], "new"],
  ]
  expect(tabsOf(putBeside(now, "new", beside, true))).toEqual(joined)
  expect(putBeside(now, "a", beside, true)).toBe(now)
  // One that covers the folder goes to the others.
  expect(tabsOf(putBeside(now, "b", beside, true))[1]).toEqual([["a", "b"], "b"])
})
