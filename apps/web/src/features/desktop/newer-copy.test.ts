import { afterEach, beforeEach, expect, jest, test } from "bun:test"

import { NewerCopy } from "./newer-copy"

beforeEach(() => void jest.useFakeTimers())
afterEach(() => void jest.useRealTimers())

test("a text copied here goes there once, and not over what was copied there after it", () => {
  const copy = new NewerCopy()
  expect(copy.isHere("one")).toBe(true)
  copy.same("one")
  expect(copy.isHere("one")).toBe(false)
  // A picture is copied there, of which nothing comes here.
  copy.copied()
  copy.leaves()
  expect(copy.isHere("one")).toBe(false)
  expect(copy.isHere("two")).toBe(true)
  expect(copy.isHere("")).toBe(false)
})

test("what was just copied there is newer, also before the news of it", () => {
  const copy = new NewerCopy()
  copy.copies()
  expect(copy.isHere("old")).toBe(false)
  // Nothing was selected there.
  jest.advanceTimersByTime(1500)
  expect(copy.isHere("old")).toBe(true)
  copy.copied()
  jest.advanceTimersByTime(60_000)
  expect(copy.isHere("old")).toBe(false)
  copy.leaves()
  expect(copy.isHere("new")).toBe(true)
})

test("a paste does not give something older than a picture here, but what was copied there after it", () => {
  const copy = new NewerCopy()
  expect(copy.isStuck("image/png:10")).toBe(true)
  expect(copy.isStuck("image/png:10")).toBe(true)
  copy.copied()
  expect(copy.isStuck("image/png:10")).toBe(false)
  copy.leaves()
  expect(copy.isStuck("image/png:10")).toBe(false)
  // Another one, copied here since.
  expect(copy.isStuck("image/png:20")).toBe(true)
  // Text goes its own way, and so does an empty clipboard.
  expect(copy.isStuck("")).toBe(false)
  copy.copies()
  expect(copy.isStuck("image/png:20")).toBe(false)
})
