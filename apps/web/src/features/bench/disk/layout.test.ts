import { expect, test } from "bun:test"
import { createStore } from "jotai"

import { layoutAtom } from "./layout"

test("a tab keeps how it shows its files, and a new one begins with what was chosen last", () => {
  const store = createStore()
  const [left, right, later] = [layoutAtom("left"), layoutAtom("right"), layoutAtom("later")]
  store.set(left, {})
  store.set(right, {})
  store.set(left, { view: "columns" })
  expect(store.get(right).view).toBe("list")
  expect(store.get(left).view).toBe("columns")
  expect(store.get(later).view).toBe("columns")
})
