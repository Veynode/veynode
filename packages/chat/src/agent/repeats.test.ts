import { expect, test } from "bun:test"

import { appKey, withoutRepeats } from "./repeats"
import { rowsOf } from "./rows"
import type { Timeline, TimelineItem } from "./timeline"

const lasting = new Set([appKey("ios", "simulator")])
const app = (id: string, more: object = {}, tool = "simulator", result: unknown = {}) =>
  ({
    ...{ id, seq: 0, kind: "tool", status: "completed", content: [], title: id },
    ...{ app: { id: `app ${id}`, title: "App", server: "ios", input: {}, call: { id, tool }, result }, ...more },
  }) as unknown as TimelineItem
const text = (id: string) => ({ id, seq: 0, kind: "text", text: id }) as unknown as TimelineItem
const read = (items: TimelineItem[], cut?: TimelineItem[]) =>
  withoutRepeats({ seq: 1, running: false, items, cut } as Timeline, lasting).items
const cards = (items: TimelineItem[]) => items.flatMap((one) => (one.kind === "tool" && one.app ? [one.id] : []))

test("an App that goes on has one card, the last, and the calls before are steps", () => {
  const items = [app("a"), app("b"), text("t"), app("c")]
  expect(cards(read(items))).toEqual(["c"])
  expect(rowsOf({ seq: 1, running: false, items: read(items) } as Timeline).map(({ id }) => id)).toEqual([
    "a",
    "t",
    "c",
  ])
  // The same objects again, so that no row is drawn anew.
  expect(read(items)[0]).toBe(read(items)[0]!)
  // The last one is further on than the page has read.
  expect(cards(read([app("a")], [app("b")]))).toEqual([])
})

test("what came of a single call keeps its card", () => {
  const items = [app("a", {}, "chart"), app("b", {}, "chart"), app("c")]
  expect(read(items)).toBe(items)
})

test("one that failed or is on its way takes the place of none", () => {
  const items = [app("a"), app("b", {}, "simulator", null), app("c", {}, "simulator", { isError: true })]
  expect(cards(read(items))).toEqual(["a"])
  const coming = { ...app("d"), app: { ...(app("d") as { app: object }).app, result: undefined } } as TimelineItem
  expect(cards(read([app("a"), coming]))).toEqual(["a", "d"])
  expect(cards(read([items[1]!]))).toEqual(["b"])
})

test("where the person opened it nothing is left once the agent has, and else the last time", () => {
  const byPerson = { byPerson: true }
  expect(read([app("a"), app("b", byPerson)]).map(({ id }) => id)).toEqual(["a"])
  expect(read([app("a", byPerson), app("b", byPerson)]).map(({ id }) => id)).toEqual(["b"])
})
