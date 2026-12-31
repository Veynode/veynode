import { expect, test } from "bun:test"

import type { Place } from "../data/nodes"
import { badgeLabelOf, stepOf, wordsOf } from "./updating"

const place = (update: object | undefined, more: object = {}) =>
  ({
    reach: "there",
    ...more,
    view: {
      status: "online",
      protocol: 144,
      ...more,
      update: update === undefined ? undefined : { version: "1.0.0", stage: "found", ...update },
    },
  }) as Place

test("a computer that restarts for its update is under way until it stays away", () => {
  const starting = { next: "2.0.0", stage: "starting" }
  expect(stepOf(place(starting, { status: "offline", reach: "lapse" }))).toEqual({ is: "starting" })
  expect(stepOf(place(starting, { status: "offline", reach: "away" }))).toBeUndefined()
  // Switched off with an update waiting: that is not on its way.
  expect(stepOf(place({ next: "2.0.0" }, { status: "offline", reach: "lapse" }))).toBeUndefined()
})

test("what an update would break into is asked before it is found again, and forgotten once it goes on", () => {
  const asked = { isPending: false, chats: [{ sessionId: "1", title: "Chat" }] }
  expect(stepOf(place({ next: "2.0.0" }), asked)?.is).toBe("breaks")
  expect(stepOf(place({ next: "2.0.0", stage: "coming", share: 0.5 }), asked)).toEqual({ is: "coming", share: 0.5 })
  expect(stepOf(place({}), asked)).toBeUndefined()
})

test("a computer behind another connected computer is marked outdated even before its own check runs", () => {
  const newer = place({ version: "0.2.14" })
  const older = place({ version: "0.2.12" })
  const store = place({ version: "0.2.12", fromStore: true })
  const all = [newer, older, store]

  const step = stepOf(older, undefined, all)
  expect(step).toEqual({ is: "found", next: "0.2.14" })
  expect(wordsOf(older, step!)).toBe("0.2.12 → 0.2.14")
  expect(badgeLabelOf(step!)).toBe("Outdated")
  // Microsoft Store lags npm and only trusts its own check.
  expect(stepOf(store, undefined, all)).toBeUndefined()
  expect(stepOf(newer, undefined, all)).toBeUndefined()
})

test("too-old computers surface version transition when known and fallback copy otherwise", () => {
  const newer = place({ version: "0.2.14" })
  const withVersion = place({ version: "0.2.8" }, { status: "outdated", protocol: 40 })
  const preUpdater = place(undefined, { status: "outdated", protocol: 10 })

  const found = stepOf(withVersion, undefined, [newer, withVersion])
  expect(found).toEqual({ is: "found", next: "0.2.14" })
  expect(wordsOf(withVersion, found!)).toBe("0.2.8 → 0.2.14")
  expect(badgeLabelOf(found!)).toBe("Outdated")

  const manual = stepOf(preUpdater, undefined, [newer, preUpdater])
  expect(manual).toEqual({ is: "byHand", how: undefined })
  expect(wordsOf(preUpdater, manual!)).toBe("Too old for this page")
})
