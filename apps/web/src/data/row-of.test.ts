import { expect, test } from "bun:test"
import type { Session } from "@veynode/protocol"

import { rowsOf } from "./row-of"

const chat = (id: string, more: Partial<Session> = {}): Session => ({
  ...{ id, agent: "claude", cwd: "/work", title: id, status: "idle", createdAt: 1, updatedAt: 1 },
  ...more,
})
const other = (id: string, more: Partial<Session> = {}) => chat(id, { parentSessionId: "a", full: true, ...more })

test("the row of a session says what its chat that needs the person says, and leads there", () => {
  const asking = { requestId: "r", at: 5, text: "ls" }
  const [row] = rowsOf({
    sessions: [chat("a", { status: "running", said: "mine" })],
    sides: [other("b", { agent: "codex", status: "waiting", asking, updatedAt: 5, said: "yours" })],
  })
  expect(row).toMatchObject({ id: "a", title: "a", status: "waiting", asking, updatedAt: 5, said: "yours" })
  expect(row).toMatchObject({ speaks: "b", agents: ["claude", "codex"] })
})

test("a session that waits itself speaks for itself, and one that only works leads nowhere else", () => {
  const waiting = { sessions: [chat("a", { status: "waiting" })], sides: [other("b", { status: "waiting" })] }
  expect(rowsOf(waiting)[0]).toMatchObject({ status: "waiting", speaks: undefined, agents: undefined })
  const working = { sessions: [chat("a")], sides: [other("b", { status: "running" })] }
  expect(rowsOf(working)[0]).toMatchObject({ status: "running", speaks: undefined })
})

test("a side chat changes nothing of the row", () => {
  const known = { sessions: [chat("a")], sides: [chat("b", { parentSessionId: "a", status: "waiting" })] }
  expect(rowsOf(known)).toBe(known.sessions)
})

test("a group keeps its row until its own session or its other chats change", () => {
  const a = chat("a")
  const sides = [other("b", { status: "running" })]
  const [row] = rowsOf({ sessions: [a], sides })
  expect(rowsOf({ sessions: [chat("c"), a], sides })[1]).toBe(row)
  expect(rowsOf({ sessions: [{ ...a, title: "new" }], sides })[0]?.title).toBe("new")
  expect(rowsOf({ sessions: [a], sides: [other("b")] })[0]?.status).toBe("idle")
})

test("only the group whose chats changed gets a new row, including when the tie winner changes", () => {
  const sessions = [chat("a"), chat("b")]
  const first = other("one", { status: "waiting" })
  const second = other("two", { status: "waiting" })
  const third = other("three", { parentSessionId: "b", status: "running" })
  const rows = rowsOf({ sessions, sides: [first, second, third] })
  expect(rowsOf({ sessions, sides: [chat("question", { parentSessionId: "b" }), first, second, third] })).toBe(rows)
  const changed = rowsOf({ sessions, sides: [second, first, third] })
  expect(rows[0]?.speaks).toBe("one")
  expect(changed[0]?.speaks).toBe("two")
  expect(changed[1]).toBe(rows[1])
  const removed = rowsOf({ sessions, sides: [third] })
  expect(removed[0]).toBe(sessions[0])
  expect(removed[1]).toBe(rows[1])
  expect(rowsOf({ sessions, sides: [] })).toBe(sessions)
})

test("moving a side chat between parents restores the old row and updates the new one in place", () => {
  const sessions = [chat("a"), chat("b"), chat("c")]
  const first = other("side", { status: "running" })
  const moved = { ...first, parentSessionId: "c" }
  const before = rowsOf({ sessions, sides: [first] })
  const after = rowsOf({ sessions, sides: [moved] })
  expect(before[0]?.status).toBe("running")
  expect(after[0]).toBe(sessions[0])
  expect(after[2]?.status).toBe("running")
  const waiting = rowsOf({ sessions, sides: [{ ...moved, status: "waiting" }] })
  expect(waiting[2]?.speaks).toBe("side")
  expect(waiting[1]).toBe(sessions[1])
})

test("the chat needing an answer speaks while times and agents come from the whole group", () => {
  const sessions = [chat("a", { updatedAt: 3, endedAt: 4, agent: "claude" })]
  const sides = [
    other("b", { agent: "codex", status: "waiting", askedAt: 6, said: "waiting" }),
    other("c", { agent: "claude", updatedAt: 8, askedAt: 5, endedAt: 7, said: "latest" }),
  ]
  expect(rowsOf({ sessions, sides })[0]).toMatchObject({
    speaks: "b",
    said: "waiting",
    updatedAt: 8,
    askedAt: 6,
    endedAt: 7,
    agents: ["claude", "codex"],
  })
})
