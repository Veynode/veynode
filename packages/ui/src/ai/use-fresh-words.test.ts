import { expect, test } from "bun:test"

import { freshFrom } from "./use-fresh-words"

const lines = Array.from({ length: 50 }, (_, i) => `line ${i}`)
const end = "What stands under the code has been there for a while."

test("only what comes after the end of a text is new", () => {
  expect(freshFrom("", "One")).toBe(0)
  expect(freshFrom("One", "One two")).toBe(3)
  expect(freshFrom("One two", "One")).toBe(3)
})

test("code that is drawn in another way, away from the view or near it, makes nothing after it new", () => {
  const near = lines.join("") + end
  const far = `${lines.join("\n")}\n${end}`
  expect(freshFrom(near, far)).toBe(far.length)
  expect(freshFrom(far, near)).toBe(near.length)
  expect(freshFrom(near, `${far} More.`)).toBe(far.length)
  expect(freshFrom(far, `${near} More.`)).toBe(near.length)
})
