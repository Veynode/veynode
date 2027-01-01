import { expect, test } from "bun:test"
import type { Bench, Session } from "@veynode/protocol"

import { nothingYet, told } from "./node-view"

const session = (id: string, createdAt: number, more: Partial<Session> = {}): Session => ({
  id,
  agent: "claude",
  cwd: "/work",
  title: id,
  status: "idle",
  createdAt,
  updatedAt: createdAt,
  ...more,
})
const idsOf = (all: Session[] | undefined) => all?.map(({ id, status }) => `${id} ${status}`)

test("what a session is now takes the place of what it was, the newest first, and side chats and runs are in no list", () => {
  const known = {
    ...nothingYet,
    sessions: [session("b", 2), session("a", 1)],
    sides: [session("run", 4, { run: { task: "t" } })],
  }
  const hear = (one: Session) => {
    const { sessions, sides } = told(known, { event: "session", session: one })!
    return [idsOf(sessions), idsOf(sides)]
  }
  expect(hear(session("a", 1, { status: "running" }))).toEqual([["b idle", "a running"], ["run idle"]])
  expect(hear(session("c", 3))).toEqual([["c idle", "b idle", "a idle"], ["run idle"]])
  expect(hear(session("side", 3, { parentSessionId: "a" }))).toEqual([
    ["b idle", "a idle"],
    ["side idle", "run idle"],
  ])
})

test("the tabs of Global are nobody's before the node has said whose", () => {
  const bench: Bench = { tabs: [{ id: "w", kind: "web", url: "" }], canReopen: false }
  expect(told(nothingYet, { event: "global", bench })).toBeUndefined()
  const global = { session: session("g", 1), bench: { tabs: [], canReopen: true } }
  expect(told({ ...nothingYet, global }, { event: "global", bench })).toEqual({ global: { ...global, bench } })
})

test("a new announcement wins a tie and only moving to another list changes both", () => {
  const known = { ...nothingYet, sessions: [session("a", 2), session("b", 2)] }
  const latest = { ...known, ...told(known, { event: "session", session: session("b", 2) }) }
  expect(idsOf(latest.sessions)).toEqual(["b idle", "a idle"])
  expect(latest.sides).toBe(known.sides)
  const side = { ...latest, ...told(latest, { event: "session", session: session("b", 2, { parentSessionId: "a" }) }) }
  expect(idsOf(side.sessions)).toEqual(["a idle"])
  expect(idsOf(side.sides)).toEqual(["b idle"])
  expect(told(side, { event: "session_removed", sessionId: "b" })?.sessions).toBe(side.sessions)
  expect(told(side, { event: "session", session: session("b", 2) })).toEqual({ sessions: latest.sessions, sides: [] })
})
