import { afterEach, beforeEach, expect, jest, test } from "bun:test"

import { byFrame } from "./by-frame"

beforeEach(() => void jest.useFakeTimers())
afterEach(() => void jest.useRealTimers())

function setup() {
  const sources = new Set<() => void>()
  const hear = byFrame((listener) => {
    sources.add(listener)
    return () => void sources.delete(listener)
  })
  return { hear, sources, change: () => sources.forEach((tell) => tell()) }
}

test("the first change is told at once, those within its frame together, and the last one never gets lost", () => {
  const { hear, change } = setup()
  let state = 0
  const heard: number[] = []
  hear(() => heard.push(state))
  const to = (next: number) => {
    state = next
    change()
  }
  to(1)
  expect(heard).toEqual([1])
  to(2)
  to(3)
  expect(heard).toEqual([1])
  jest.advanceTimersByTime(16)
  expect(heard).toEqual([1, 3])
  // Also what comes in the frame after that one waits for its end.
  to(4)
  expect(heard).toEqual([1, 3])
  jest.advanceTimersByTime(16)
  expect(heard).toEqual([1, 3, 4])
  jest.advanceTimersByTime(100)
  to(5)
  expect(heard).toEqual([1, 3, 4, 5])
})

test("it listens only while someone does, and then starts afresh", () => {
  const { hear, sources, change } = setup()
  let count = 0
  const leave = hear(() => count++)
  change()
  change()
  leave()
  expect(sources.size).toBe(0)
  jest.advanceTimersByTime(100)
  expect(count).toBe(1)
  hear(() => count++)
  change()
  expect(count).toBe(2)
})
