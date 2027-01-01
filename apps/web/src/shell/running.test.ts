import { expect, test } from "bun:test"
import type { BenchTab, Running, Session } from "@veynode/protocol"

import { nothingYet } from "../data/node-view"
import type { NodeStore } from "../data/node"
import type { LivePlace } from "../data/nodes"
import { countRunning, runningOn } from "./running"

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
const terminal: BenchTab = { id: "t", kind: "terminal", title: "Terminal", ended: false }
const task = { id: "1", title: "Dev server", kind: "command" as const, canStop: true }

const place = (running: Running[], reach: LivePlace["reach"] = "there"): LivePlace => ({
  ...{ id: undefined, device: undefined, isControlled: false },
  isHere: true,
  name: "Mac",
  node: {} as NodeStore,
  reach,
  view: {
    ...nothingYet,
    status: reach === "there" ? "online" : "offline",
    reach,
    understood: true,
    sessions: [session("rests", 4), session("new", 2), session("old", 1)],
    sides: [session("side", 3, { parentSessionId: "old" })],
    global: {
      session: session("global", 0),
      bench: { tabs: [terminal, { id: "b", kind: "blank" }], canReopen: false },
    },
    running,
  },
})

test("what a side chat runs is with its chat, and the tabs of no chat come first", () => {
  const groups = runningOn([
    place([
      { sessionId: "side", tasks: [task], tabs: [] },
      { sessionId: "old", tasks: [], tabs: [terminal] },
      { sessionId: "new", tasks: [task], tabs: [] },
      { sessionId: "rests", tasks: [], tabs: [] },
      { sessionId: "deleted", tasks: [task], tabs: [] },
    ]),
  ])
  expect(groups.map(({ id }) => id)).toEqual(["global", "new", "old"])
  expect(groups[2]!.tasks).toEqual([{ sessionId: "side", task }])
  expect(countRunning(groups)).toBe(2)
})

test("a page that the browser here has of another computer is with its chat, also once that computer is away", () => {
  const page = (sessionId: string) => ({
    id: `mini 1 ${sessionId}`,
    computer: "mini",
    sessionId,
    url: "http://localhost:1/",
  })
  const pages = [page("side"), page("global"), page("deleted")]
  const here = { ...place([]), device: "mac" }
  here.view = { ...here.view, global: undefined, sessions: [], sides: [], localhosts: pages }
  const mini = { ...place([], "away"), isHere: false, id: "mini", device: "mini" }
  expect(runningOn([here, mini], here).map(({ id, place, pages }) => [id, place.id, pages.length])).toEqual([
    ["global", "mini", 2],
    ["old", "mini", 1],
  ])
  expect(runningOn([here, mini])).toEqual([])
})

test("of a computer that is away nobody knows what runs", () => {
  expect(runningOn([place([{ sessionId: "new", tasks: [task], tabs: [] }], "away")])).toEqual([])
})
