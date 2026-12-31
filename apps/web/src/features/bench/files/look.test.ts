import { expect, test } from "bun:test"
import { createStore } from "jotai"

import { lookAtom, positionAtom } from "./look"

test("each session retains its tree and scroll anchor when another one changes", () => {
  const store = createStore()
  store.set(lookAtom("one"), { open: new Set(["src"]), file: "src/main.ts" })
  store.set(positionAtom("one"), { key: "src", top: -4 })
  store.set(lookAtom("two"), { file: "README.md" })
  store.set(positionAtom("two"), { key: "README.md", top: -2 })
  expect(store.get(lookAtom("one")).open).toEqual(new Set(["src"]))
  expect(store.get(lookAtom("one")).file).toBe("src/main.ts")
  expect(store.get(positionAtom("one"))).toEqual({ key: "src", top: -4 })
})

test("leaving the preview keeps the file in the unsaved edit check", () => {
  const store = createStore()
  const tree = lookAtom("one")
  store.set(tree, { file: "a" })
  store.set(tree, { file: "b" })
  store.set(tree, { file: undefined })
  expect(store.get(tree).file).toBeUndefined()
  expect(store.get(tree).seen).toEqual(new Set(["a", "b"]))
})
