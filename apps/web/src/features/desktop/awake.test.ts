import { afterEach, beforeEach, expect, jest, test } from "bun:test"

import { IDLE_MS, keepAwake } from "./awake"

beforeEach(() => void jest.useFakeTimers())
afterEach(() => void jest.useRealTimers())

const settled = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}

/** The browser's side: the locks it gave. */
function locks() {
  const given: { released: boolean; release: () => Promise<void> }[] = []
  const request = async () => {
    const lock = {
      released: false,
      release: async () => {
        lock.released = true
      },
    }
    given.push(lock)
    return lock
  }
  return { request, held: () => given.filter((lock) => !lock.released).length, given }
}

test("the screen is let go after a while without input, and held again with the next", async () => {
  const { request, held, given } = locks()
  const awake = keepAwake(request)
  await settled()
  jest.advanceTimersByTime(IDLE_MS - 1)
  awake.acted()
  jest.advanceTimersByTime(IDLE_MS - 1)
  expect(held()).toBe(1)
  expect(given).toHaveLength(1)
  jest.advanceTimersByTime(1)
  expect(held()).toBe(0)
  awake.acted()
  await settled()
  expect(held()).toBe(1)
  awake.end()
  expect(held()).toBe(0)
})

test("one that the browser let go of, or refused, is asked for again", async () => {
  const { request, held, given } = locks()
  let isRefused = true
  const awake = keepAwake(() => (isRefused ? Promise.reject(new Error("Low battery")) : request()))
  await settled()
  isRefused = false
  awake.acted()
  await settled()
  given[0]!.released = true
  awake.acted()
  await settled()
  expect(held()).toBe(1)
  expect(given).toHaveLength(2)
  awake.end()
})

test("one that comes after the end is let go at once", async () => {
  const { request, held, given } = locks()
  keepAwake(request).end()
  await settled()
  expect(given).toHaveLength(1)
  expect(held()).toBe(0)
})
