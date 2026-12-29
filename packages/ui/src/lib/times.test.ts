import { expect, test } from "bun:test"

import { ageOf, timesAt } from "./times"

const at = (month: number, day: number, hour = 0, minute = 0, year = 2026) =>
  new Date(year, month - 1, day, hour, minute).getTime()
const now = at(12, 25, 15, 40)
// Some engines put a narrow space before AM and PM.
const plain = (text: string) => text.replaceAll("\u202f", " ")

test("writes the clock of a device that counts to 24, and of one that counts to 12", () => {
  const [long, short] = [timesAt(now, false), timesAt(now, true)]
  const hours = [at(12, 25, 0, 5), at(12, 25, 9), at(12, 25, 12), now]
  expect(hours.map(long.clock)).toEqual(["00:05", "09:00", "12:00", "15:40"])
  expect(hours.map(short.clock).map(plain)).toEqual(["12:05 AM", "9:00 AM", "12:00 PM", "3:40 PM"])
})

test("names the day only when it is not today, and the year only when it is another one", () => {
  const times = timesAt(now, false)
  expect([at(12, 25), at(12, 25, 23, 59), at(12, 24, 23, 59), at(12, 26)].map(times.when)).toEqual([
    "00:00",
    "23:59",
    "Dec 24",
    "Dec 26",
  ])
  expect(times.time(at(12, 24, 9))).toBe("Dec 24, 09:00")
  expect([at(12, 25), at(12, 24), at(12, 23, 23, 59)].map(times.dayAndTime)).toEqual([
    "Today at 00:00",
    "Yesterday at 00:00",
    "Dec 23, 23:59",
  ])
  expect(times.time(at(12, 24, 9, 0, 2025))).toBe("Dec 24, 2025, 09:00")
})

test("writes a compact relative age across seconds, minutes, hours, days, weeks and years", () => {
  const m = 60_000
  const h = 60 * m
  const d = 24 * h
  expect(ageOf(now + 10_000, now)).toBe("now")
  expect(ageOf(now, now)).toBe("now")
  expect(ageOf(now - 59_999, now)).toBe("now")
  expect(ageOf(now - m, now)).toBe("1m")
  expect(ageOf(now - 45 * m, now)).toBe("45m")
  expect(ageOf(now - (h - 1), now)).toBe("59m")
  expect(ageOf(now - h, now)).toBe("1h")
  expect(ageOf(now - 23 * h, now)).toBe("23h")
  expect(ageOf(now - d, now)).toBe("1d")
  expect(ageOf(now - 6 * d, now)).toBe("6d")
  expect(ageOf(now - 7 * d, now)).toBe("1w")
  expect(ageOf(now - 364 * d, now)).toBe("52w")
  expect(ageOf(now - 365 * d, now)).toBe("1y")
})
