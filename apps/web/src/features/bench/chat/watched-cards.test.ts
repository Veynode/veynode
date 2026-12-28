import type { Timeline } from "@veynode/chat/log"
import { expect, test } from "bun:test"

import { type WatchedTab, withCard } from "./watched-cards"

type Item = Timeline["items"][number]
const item = (id: string, kind: string, more: object = {}) => ({ id, seq: 0, kind, ...more }) as Item
const page: WatchedTab = { id: "web-1", kind: "web", url: "https://example.com" }
const desktop: WatchedTab = { id: "desktop", kind: "desktop" }

test("what the agent uses has one card, at the call it began with in the last turn", () => {
  const items = [item("p", "prompt"), item("a", "tool"), item("t", "text")]
  const first = withCard([], "s", page, items)
  expect(first.map(({ at }) => at)).toEqual(["a"])
  const later = [...items, item("b", "tool")]
  const both = withCard(first, "s", desktop, later)
  expect(both.map(({ at }) => at)).toEqual(["a", "b"])
  expect(withCard(both, "s", page, later)).toBe(both)
  // One that was sent while it worked begins no turn.
  const waited = [...later, item("w", "prompt", { waited: true }), item("c", "tool")]
  expect(withCard(both, "s", page, waited)).toBe(both)
  const next = [...later, item("q", "prompt"), item("d", "tool")]
  expect(withCard(both, "s", page, next).map(({ at }) => at)).toEqual(["b", "d"])
  const again: WatchedTab = { id: "web-2", kind: "web", url: "https://example.com/cart" }
  expect(withCard(both, "s", again, next).map(({ at }) => at)).toEqual(["b", "d"])
})

test("before the call is known there is no card, and that of a subagent is at the call that started it", () => {
  const none = withCard([], "s", page, [item("a", "tool"), item("p", "prompt")])
  expect(none).toEqual([])
  const nested = [item("p", "prompt"), item("a", "tool"), item("b", "tool", { parent: "a" })]
  expect(withCard([], "s", page, nested).map(({ at }) => at)).toEqual(["a"])
})
