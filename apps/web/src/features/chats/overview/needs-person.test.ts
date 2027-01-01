import { expect, test } from "bun:test"
import type { Session } from "@veynode/protocol"

import { waitingOf } from "./needs-person"

const chat = (id: string, status: Session["status"], updatedAt: number, more: Partial<Session> = {}): Session => ({
  ...{ id, agent: "claude", cwd: "/w", title: id, status, createdAt: 0, updatedAt },
  ...more,
})
const asks = (id: string, at: number) => chat(id, "waiting", 9, { asking: { requestId: "r", at, text: "?" } })
const ids = (sessions: Session[], before: string[] = []) => waitingOf(sessions, before).map(({ id }) => id)

test("the latest question is next to the composer, and what failed unseen stands above the questions", () => {
  const all = [
    asks("early", 2),
    chat("failed", "idle", 20, { failed: true, unseen: true }),
    chat("opened", "idle", 21, { failed: true }),
    chat("works", "running", 22),
    asks("late", 8),
  ]
  expect(ids(all)).toEqual(["late", "early", "failed"])
})

test("one that was answered keeps its place, and a later one stands above all", () => {
  const all = [asks("new", 30), chat("late", "running", 10), asks("early", 2)]
  expect(ids(all, ["late", "early"])).toEqual(["late", "early", "new"])
  expect(ids(all, ["gone", "early"])).toEqual(["early", "new"])
})
