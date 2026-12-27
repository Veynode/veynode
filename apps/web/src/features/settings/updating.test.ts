import { expect, test } from "bun:test"

import type { Place } from "../../data/nodes"
import { stepOf } from "./updating"

const place = (update: object, more: object = {}) =>
  ({
    reach: "there",
    ...more,
    view: { status: "online", ...more, update: { version: "1", stage: "found", ...update } },
  }) as Place

test("a computer that restarts for its update is under way until it stays away", () => {
  const starting = { next: "2", stage: "starting" }
  expect(stepOf(place(starting, { status: "offline", reach: "lapse" }))).toEqual({ is: "starting" })
  expect(stepOf(place(starting, { status: "offline", reach: "away" }))).toBeUndefined()
  // Switched off with an update waiting: that is not on its way.
  expect(stepOf(place({ next: "2" }, { status: "offline", reach: "lapse" }))).toBeUndefined()
})

test("what an update would break into is asked before it is found again, and forgotten once it goes on", () => {
  const asked = { isPending: false, chats: [{ sessionId: "1", title: "Chat" }] }
  expect(stepOf(place({ next: "2" }), asked)?.is).toBe("breaks")
  expect(stepOf(place({ next: "2", stage: "coming", share: 0.5 }), asked)).toEqual({ is: "coming", share: 0.5 })
  expect(stepOf(place({}), asked)).toBeUndefined()
})
