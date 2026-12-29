import { expect, test } from "bun:test"

import { walk } from "./steps"

test("a folder is a step, and Back forgets those after it, however far it goes", () => {
  expect(walk([], "a", false)).toEqual(["a"])
  expect(walk(["a", "b"], "c", false)).toEqual(["a", "b", "c"])
  expect(walk(["a", "b", "c"], "b", false)).toEqual(["a", "b"])
  expect(walk(["a", "b", "c"], "a", true)).toEqual(["a"])
  // Gone there anew, as from the list of places, it is one more step.
  expect(walk(["a", "b", "c"], "a", false)).toEqual(["a", "b", "c", "a"])
})
