import type { Session } from "@veynode/protocol"
import { expect, test } from "bun:test"

import type { Place } from "../../data/nodes"
import { sourcesOf } from "./folders"

test("chat sources survive a rename but follow the computers and their current branches", () => {
  const session = { id: "a", branch: "work", endedAt: 2 } as Session
  const sessions = [session]
  const other = { id: "other", view: { sessions } } as Place
  const home = { ...other, id: undefined, view: { ...other.view, sessions: [] } }
  const first = sourcesOf(sessions, [home, other])
  expect(first.sourceOf.get("a")).toBe(1)
  expect(sourcesOf(sessions, [home, { ...other, name: "Studio" }])).toBe(first)
  const moved = sourcesOf(sessions, [other, home])
  expect(moved.sourceOf.get("a")).toBe(0)
  expect(moved.branches).toEqual(["a:work:2", ""])
  const next = { ...other, view: { ...other.view, sessions: [{ ...session, branch: "next" }] } }
  expect(sourcesOf(sessions, [next, home]).branches).toEqual(["a:next:2", ""])
})
