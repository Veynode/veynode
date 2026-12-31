import { expect, test } from "bun:test"
import { createStore } from "jotai"

import { paramOf } from "../tab-menu"
import { layoutAtom } from "./layout"

test("a new tab inherits the last view and sort chosen in its session without changing existing tabs", () => {
  const store = createStore()
  const left = layoutAtom(paramOf("one", "left"))
  const right = layoutAtom(paramOf("one", "right"))
  const later = layoutAtom(paramOf("one", "later"))
  const order = { by: "size", down: true } as const
  store.set(left, {})
  store.set(right, {})
  store.set(left, { view: "columns" })
  store.set(right, { order })
  store.set(layoutAtom(paramOf("two", "left")), { view: "gallery", order: { by: "kind", down: false } })
  expect(store.get(right).view).toBe("list")
  expect(store.get(left).order.by).toBe("name")
  expect(store.get(later)).toMatchObject({ view: "columns", order })
})

test("places and column widths belong only to their tab and resizing leaves the session defaults alone", () => {
  const store = createStore()
  const left = layoutAtom(paramOf("one", "left"))
  const right = layoutAtom(paramOf("one", "right"))
  const initial = store.get(left)
  store.set(left, {})
  store.set(right, { view: "columns" })
  const sizes = { places: 250, column: 300, widths: { src: 340 } }
  store.set(left, sizes)
  expect(store.get(left)).toMatchObject(sizes)
  expect(store.get(right)).toEqual({ ...initial, view: "columns" })
  expect(store.get(layoutAtom(paramOf("one", "later")))).toEqual(store.get(right))
})
