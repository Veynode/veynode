import { expect, test } from "bun:test"

import { chooseIn, chooseOver, nearest, touched } from "./band"

const all = ["a", "b", "c", "d", "e", "f", "g"]

test("a band touches rows that are only reached at an edge, and none past the last one", () => {
  const list = { count: 7, across: 1, left: 8, top: 28, width: 500, height: 32 }
  expect(touched(list, { left: 300, right: 310, top: 28 + 40, bottom: 28 + 97 })).toEqual([1, 2, 3])
  expect(touched(list, { left: 300, right: 310, top: 28 + 6.5 * 32, bottom: 2000 })).toEqual([6])
  expect(touched(list, { left: 300, right: 310, top: 400, bottom: 500 })).toEqual([])
})

test("among icons it takes a block of them, and not one whose edge alone it touches", () => {
  const icons = { count: 7, across: 3, left: 0, top: 0, width: 100, height: 100 }
  expect(touched(icons, { left: 150, right: 250, top: 50, bottom: 250 })).toEqual([1, 2, 4, 5])
  expect(touched(icons, { left: 90, right: 110, top: 0, bottom: 300 })).toEqual([])
})

test("with a key it adds to what was chosen, or turns it round, and the keys go on from its end", () => {
  const before = { names: ["b", "f"], last: "f", from: "b" }
  expect(chooseIn(before, all, [1, 2], "only", false)).toEqual({ names: ["b", "c"], from: "b", last: "c" })
  expect(chooseIn(before, all, [1, 2], "too", false).names).toEqual(["b", "c", "f"])
  expect(chooseIn(before, all, [1, 2], "turn", false).names).toEqual(["c", "f"])
  expect(chooseIn(before, all, [1, 2, 3], "only", true).last).toBe("b")
  expect(chooseIn(before, all, [], "only", false)).toEqual({ names: [] })
})

test("a finger over the circles chooses all it passes, or gives them up as the first one, and what it goes back from is as before", () => {
  const before = { names: ["b", "f"], last: "f", from: "b" }
  expect(chooseOver(before, all, 2, 4)).toEqual({ names: ["b", "c", "d", "e", "f"], from: "c", last: "e" })
  expect(chooseOver(before, all, 2, 3).names).toEqual(["b", "c", "d", "f"])
  expect(chooseOver(before, all, 5, 3).names).toEqual(["b"])
  expect(chooseOver(before, all, 5, 0)).toEqual({ names: [] })
})

test("a finger beside or past the files is at the nearest one", () => {
  const icons = { count: 7, across: 3, left: 10, top: 20, width: 100, height: 100 }
  expect(nearest(icons, { x: 150, y: 130 })).toBe(4)
  expect(nearest(icons, { x: 500, y: -30 })).toBe(2)
  expect(nearest(icons, { x: 250, y: 900 })).toBe(6)
})
