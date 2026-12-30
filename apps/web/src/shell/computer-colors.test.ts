import { colorChoices } from "@veynode/ui"
import { expect, test } from "bun:test"

import { colorsOf } from "./computer-colors"

const some = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `computer-${i}` }))

test("each computer has a color of its own as long as there are any, whichever is named first", () => {
  const all = some(colorChoices.length)
  const colors = colorsOf(all)
  expect(new Set(colors.values()).size).toBe(all.length)
  const turned = colorsOf(all.toReversed())
  expect(all.map(({ id }) => turned.get(id))).toEqual(all.map(({ id }) => colors.get(id)))
  expect(colorsOf(some(30)).size).toBe(30)
})

test("a chosen color stays, and no other computer gets it", () => {
  const [first, ...others] = some(8)
  const usual = colorsOf(others).get("computer-1")!
  const colors = colorsOf([{ ...first!, chosen: usual }, ...others])
  expect(colors.get("computer-0")).toBe(usual)
  expect([...colors.values()].filter((color) => color === usual)).toHaveLength(1)
})

test("one without a choice does not take the color from one of the same id that has one", () => {
  const colors = colorsOf([{ id: "twin", chosen: colorChoices[11]! }, { id: "twin" }])
  expect(colors.get("twin")).toBe(colorChoices[11]!)
})
