import { expect, test } from "bun:test"
import type { Repeat, ScheduledTask } from "@veynode/protocol"

import { draftFrom, nameFrom, repeatFrom, soonest } from "./draft"

const NOW = new Date(2026, 11, 25, 15).getTime()

test("how often a task runs is the same after its dialog, when nothing was changed there", () => {
  const all: Repeat[] = [
    { kind: "once", date: "2026-12-31", time: "23:55" },
    { kind: "hourly", minute: 15 },
    { kind: "daily", days: [1, 2, 3, 4, 5, 6, 7], time: "00:00" },
    { kind: "daily", days: [1, 2, 3, 4, 5], time: "08:30" },
    { kind: "daily", days: [7], time: "09:00" },
  ]
  for (const when of all) {
    const task = { name: "a", text: "b", when, zone: "UTC", agent: "claude", changes: "ask" } as ScheduledTask
    expect(repeatFrom(draftFrom(task, NOW))).toEqual(when)
  }
})

test("a task that goes on in a chat still does after its dialog", () => {
  const when: Repeat = { kind: "hourly", minute: 0 }
  const task = { name: "a", text: "b", when, zone: "UTC", agent: "claude", changes: "ask", chat: "c1" } as ScheduledTask
  expect(draftFrom(task, NOW).chat).toBe("c1")
})

test("a task is called by its first words", () => {
  expect(nameFrom("Run the tests. If something fails, find out why")).toBe("Run the tests")
  expect(nameFrom("看看昨天的提交。有错就告诉我")).toBe("看看昨天的提交")
  expect(nameFrom("Look at all the pull requests of the last week and sort them")).toBe(
    "Look at all the pull requests of the…",
  )
})

test("the first time for a task that runs once is after now, on a step of the picker", () => {
  const at = (minute: number, second = 0) => new Date(2026, 11, 25, 15, minute, second).getTime()
  expect(soonest(at(2, 30))).toBe(at(5))
  expect(soonest(at(5))).toBe(at(10))
})
