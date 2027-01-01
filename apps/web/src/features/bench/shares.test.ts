import { expect, test } from "bun:test"

import { heard, isHere, leaving, type Shares, stayed, taken } from "./shares"

const whole: Shares = { mine: undefined, others: new Map() }
const apart = (...mine: string[]): Shares => ({ mine, others: new Map() })
const shown = (shares: Shares) => ["a", "b", "c"].filter((key) => isHere(shares, key)).join("")

test("what a window of its own has, the others do not show until it has closed", () => {
  const left = heard(leaving(whole, "a"), "one", ["a"])
  expect(shown(left)).toBe("bc")
  expect(shown(heard(left, "one", []))).toBe("abc")
})

test("a tab that never got to a new window is back", () => {
  expect(shown(leaving(whole, "a"))).toBe("bc")
  expect(shown(stayed(leaving(whole, "a"), "a"))).toBe("abc")
  // It had got there.
  expect(shown(stayed(heard(leaving(whole, "a"), "one", ["a"]), "a"))).toBe("bc")
})

test("the window that takes a tab is the only one that has it", () => {
  expect(shown(heard(apart("a", "b"), "two", ["b"]))).toBe("a")
  expect(shown(taken(heard(apart("a"), "two", ["b", "c"]), "b"))).toBe("ab")
  expect(shown(taken(heard(whole, "one", ["a", "b"]), "a"))).toBe("ac")
})
