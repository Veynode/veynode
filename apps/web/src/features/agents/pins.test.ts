import type { Session } from "@veynode/protocol"
import { expect, test } from "bun:test"

import { underIn } from "./folders"
import { cameAt, comingsOf, PINNED, pinnedOf } from "./pins"

const chat = (id: string, more: Partial<Session> = {}): Session => ({
  ...{ id, agent: "claude", cwd: "/work", title: id, status: "idle", createdAt: 1, updatedAt: 1 },
  ...more,
})
const pinned = (...chats: Session[]) => [...pinnedOf(chats, underIn(new Map(chats.map((one) => [one.id, one]))))]

test("a pinned chat takes those that it began along, and one of these is pinned without it", () => {
  const began = [chat("a1", { startedBy: "a" }), chat("a2", { startedBy: "a1" })]
  expect(pinned(chat("a", { pinnedAt: 5 }), ...began, chat("b"))).toEqual(["a", "a1", "a2"])
  expect(pinned(chat("a"), chat("a1", { startedBy: "a", pinnedAt: 5 }), chat("b"))).toEqual(["a1"])
})

test("a pinned chat stays where it is when it is done with something", () => {
  const one = chat("a", { pinnedAt: 5, endedAt: 90 })
  expect([cameAt(PINNED, one), cameAt("/work", one)]).toEqual([5, 90])
})

test("a chat that asks comes up, with the one it is under, stays there once answered, and moves nothing that is held", () => {
  const chats = [chat("a", { endedAt: 10 }), chat("b", { endedAt: 20 }), chat("b1", { startedBy: "b", askedAt: 40 })]
  const asked = chat("c", { endedAt: 5, askedAt: 30 })
  const under = new Map([["b1", "b"]])
  const came = (held?: Map<string, number>) => Object.fromEntries(comingsOf("/work", [...chats, asked], under, held))
  expect(came()).toEqual({ a: 10, b: 40, b1: 40, c: 30 })
  expect(came(new Map([["c", 5]]))).toEqual({ a: 10, b: 40, b1: 40, c: 5 })
})

test("descendants arriving first keep their order under a pinned ancestor", () => {
  expect(pinned(chat("c", { startedBy: "b" }), chat("b", { startedBy: "a" }), chat("a", { pinnedAt: 1 }))).toEqual([
    "c",
    "b",
    "a",
  ])
})
