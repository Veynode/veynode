import { expect, test } from "bun:test"

import { completedSince, newsSince, seenIn } from "./news"

const rows = (ids: string, news = ids) => [...ids].map((id) => ({ id, news: news.includes(id) }))

test("what came since is news, older rows that are loaded are not", () => {
  const seen = seenIn(rows("cde", "ce"))
  expect(newsSince(rows("cde", "ce"), seen)).toBe(0)
  expect(newsSince(rows("abcdefg", "abcefg"), seen)).toBe(2)
  // A step that was there asks something now.
  expect(newsSince(rows("cde", "cde"), seen)).toBe(1)
  expect(newsSince(rows("abc"), seenIn([]))).toBe(0)
  expect(newsSince(rows("xyz"), seen)).toBe(0)
})

test("a reply that grew and finished while reading above the end is complete, not a second message", () => {
  const reply = { id: "e", length: 10, done: false }
  const seen = seenIn(rows("cde"), reply)
  const done = { ...reply, length: 100, done: true }
  expect(completedSince(seen, { ...done, done: false })).toBe(false)
  expect(completedSince(seen, { ...reply, done: true })).toBe(false)
  expect(completedSince(seen, done)).toBe(true)
  expect(newsSince(rows("abcde"), seen)).toBe(0)
  expect(completedSince(seen, { ...done, id: "f" })).toBe(false)
  expect(completedSince(seenIn(rows("cde"), done), done)).toBe(false)
})
