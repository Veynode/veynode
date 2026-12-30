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
