import { expect, test } from "bun:test"
import type { Session } from "@veynode/protocol"

import { taskbarChats } from "./taskbar-chats"

const chat = (id: string, more: Partial<Session> = {}): Session => ({
  ...{ id, agent: "claude", cwd: "/work", title: id, status: "idle", createdAt: 1, updatedAt: 1 },
  ...more,
})

test("the taskbar counts all main chats but lists only the first five recent titled agents", () => {
  const missing = chat("missing", { updatedAt: 3, unseen: true })
  delete missing.agent
  const chats = [
    ...Array.from({ length: 5 }, (_, i) => chat(String(i), { unseen: true })),
    chat("waiting", { status: "waiting" }),
    chat("new", { updatedAt: 2, title: "a".repeat(61) }),
    chat("empty", { title: "", updatedAt: 3, status: "waiting" }),
    missing,
    chat("side", { parentSessionId: "0", updatedAt: 3, status: "waiting" }),
    chat("task", { run: { task: "a" }, updatedAt: 3, unseen: true }),
    chat("old", { archivedAt: 4, updatedAt: 3, unseen: true }),
  ]
  expect(taskbarChats(chats, "0")).toEqual({
    waiting: 2,
    done: 5,
    recent: [{ id: "new", title: "a".repeat(60) }, ...["0", "1", "2", "3"].map((id) => ({ id, title: id }))],
  })
})
