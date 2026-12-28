import { afterEach, beforeEach, expect, jest, test } from "bun:test"

import { paced } from "./paced"

beforeEach(() => void jest.useFakeTimers())
afterEach(() => void jest.useRealTimers())

const settled = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}

test("what is asked for often is done now and then, one at a time, and once more after the last time", async () => {
  let done = () => {}
  let times = 0
  const { again, stop } = paced(() => {
    times++
    return new Promise<void>((resolve) => (done = resolve))
  }, 250)
  again()
  jest.advanceTimersByTime(1)
  expect(times).toBe(1)
  // A slow line: nothing is asked while the answer is on its way.
  for (let i = 0; i < 10; i++) {
    again()
    jest.advanceTimersByTime(100)
  }
  expect(times).toBe(1)
  done()
  await settled()
  jest.advanceTimersByTime(1)
  expect(times).toBe(2)
  done()
  await settled()
  again()
  again()
  jest.advanceTimersByTime(200)
  expect(times).toBe(2)
  jest.advanceTimersByTime(50)
  expect(times).toBe(3)
  done()
  await settled()
  // At rest it is not done any more.
  jest.advanceTimersByTime(10_000)
  expect(times).toBe(3)
  again()
  stop()
  jest.advanceTimersByTime(1000)
  expect(times).toBe(3)
})
