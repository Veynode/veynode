import { expect, test } from "bun:test"
import type { Session } from "@veynode/protocol"

import { recentChats } from "./recent-chats"

const chat = (id: string, more: Partial<Session> = {}): Session => ({
  ...{ id, agent: "claude", cwd: "/work", title: id, status: "idle", createdAt: 1, updatedAt: 1 },
  ...more,
})

test("chat mentions keep the newest of each name and break ties in list order at the limit", () => {
  const missing = chat("missing", { updatedAt: 4 })
  delete missing.agent
  const tied = Array.from({ length: 101 }, (_, i) => chat(String(i)))
  const newer = [
    chat("first", { title: "@Same", updatedAt: 3 }),
    chat("second", { title: "Same", updatedAt: 3 }),
    chat("current", { updatedAt: 4 }),
    chat("archived", { updatedAt: 4, archivedAt: 5 }),
    missing,
  ]
  const older = [chat("Same"), ...tied]
  for (const sessions of [
    [...older, ...newer],
    [...newer, ...older],
  ]) {
    const recent = recentChats(sessions, "current")
    expect(recent[0]).toEqual({ name: "Same", chat: newer[0]! })
    expect(recent.slice(1).map((entry) => entry.chat)).toEqual(tied.slice(0, 99))
  }
})
