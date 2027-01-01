import { expect, test } from "bun:test"

import { choose, NOTHING, selectionOf, step, stepRow, stillThere } from "./chosen"

const all = ["a", "b", "c", "d", "e"]

test("a row of them goes from where it began, and can turn back past that", () => {
  const begun = choose(NOTHING, all, "c", "only")
  const down = choose(begun, all, "e", "through")
  expect(down.names).toEqual(["c", "d", "e"])
  expect(choose(down, all, "a", "through").names).toEqual(["a", "b", "c"])
})

test("the keys go on from the last one and stop at the ends", () => {
  expect(step(NOTHING, all, 1, "only").names).toEqual(["a"])
  expect(step(NOTHING, all, -1, "only").names).toEqual(["e"])
  const last = choose(NOTHING, all, "e", "only")
  expect(step(last, all, 1, "only").names).toEqual(["e"])
  expect(step(step(last, all, -1, "through"), all, -1, "through").names).toEqual(["c", "d", "e"])
})

test("one more is added or taken away, and what is gone from the folder is not chosen", () => {
  const two = choose(choose(NOTHING, all, "a", "only"), all, "d", "too")
  expect(two.names).toEqual(["a", "d"])
  expect(choose(two, all, "a", "too").names).toEqual(["d"])
  expect(choose(two, all, "d", "too")).toEqual({ names: ["a"], last: "a", from: "a" })
  expect(stillThere(two, new Set(["a", "b"]))).toEqual({ names: ["a"], last: undefined, from: undefined })
  expect(stillThere(two, new Set(all))).toBe(two)
})

test("up and down go by a whole row of icons, and stay where there is none", () => {
  const all = ["a", "b", "c", "d", "e"]
  const at = (last: string) => ({ names: [last], last, from: last })
  expect(stepRow(at("b"), all, 1, 3, "only").last).toBe("e")
  expect(stepRow(at("c"), all, 1, 3, "only")).toEqual(at("c"))
  expect(stepRow(at("b"), all, -1, 3, "only")).toEqual(at("b"))
  expect(stepRow({ names: [] }, all, 1, 3, "only").last).toBe("a")
})

test("selection follows display order and counts each file once while the folder reloads", () => {
  const files = [
    { name: "a", bytes: 3, changed: 1 },
    { name: "b", bytes: 7, changed: 2 },
  ]
  const picked = selectionOf(files, ["b", "a", "b"])
  expect(picked.several).toEqual(["a", "b"])
  expect(picked.weight).toBe(10)
  expect(picked.allFiles).toBe(true)
  expect(selectionOf(files, ["a", "gone"]).allFiles).toBe(false)
  expect(selectionOf([...files, { name: "dir", folder: true, bytes: 0, changed: 2 }], ["a", "dir"]).allFiles).toBe(
    false,
  )
})
