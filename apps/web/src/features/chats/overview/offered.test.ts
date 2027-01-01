import { expect, test } from "bun:test"
import type { McpServerInfo } from "@veynode/protocol"

import type { Place } from "../../../data/nodes"
import { type Offered, pinnedBy, refreshed, rowOf } from "./offered"

const server = (name: string, title: string, more: Partial<McpServerInfo> = {}): McpServerInfo => ({
  name,
  target: "",
  pairs: [],
  status: "off",
  entries: [{ tool: "open", title, alone: true }],
  ...more,
})
/** With all its Apps pinned, if not said otherwise. */
const place = (name: string, servers: McpServerInfo[], status = "online", pinned = servers.map((one) => one.name)) =>
  ({
    id: name,
    name,
    view: { status, servers, config: { pinnedApps: pinned.map((one) => ({ server: one, tool: "open" })) } },
  }) as unknown as Place

const words = (apps: Offered[]) => apps.map(({ title, detail }) => [title, detail].join("/"))
const shown = (places: Place[]) => words(pinnedBy(places))

test("only what can be opened now and without a chat is there", () => {
  const servers = [
    server("a", "A"),
    server("b", "B", { switchedOff: true }),
    server("c", "C", { status: "sign_in" }),
    server("d", "D", { entries: [{ tool: "open", title: "D" }] }),
  ]
  expect(shown([place("Mac", servers), place("Away", [server("e", "E")], "offline")])).toEqual(["A/"])
})

test("two of the same title say which computer they are on, or which server they are of", () => {
  const notes = server("notes", "Notes")
  expect(shown([place("Mac", [notes, server("a", "A")]), place("Mini", [notes])])).toEqual([
    "Notes/Mac",
    "A/",
    "Notes/Mini",
  ])
  expect(shown([place("Mac", [notes, server("more", "Notes")])])).toEqual(["Notes/notes", "Notes/more"])
})

test("only what the person pinned is there, in the order they pinned it", () => {
  const servers = [server("a", "A"), server("b", "B"), server("c", "C")]
  expect(shown([place("Mac", servers, "online", [])])).toEqual([])
  expect(shown([place("Mac", servers, "online", ["c", "gone", "a"])])).toEqual(["C/", "A/"])
})

test("in the row that is there each App keeps its place, and those of a computer that answers late come after them", () => {
  const [mac, mini] = [place("Mac", [server("a", "A")]), place("Mini", [server("b", "B")])]
  const before = rowOf([mac], undefined)
  expect(rowOf([mac], before)).toBe(before)
  expect(words(rowOf([mini, mac], before).apps)).toEqual(["A/", "B/"])
  expect(words(rowOf([mini, place("Mac", [server("a", "A")], "offline")], before).apps)).toEqual(["A/", "B/"])
  // Where there was none the chats would move.
  const none = rowOf([place("Mac", [server("a", "A")], "online", [])], undefined)
  expect(rowOf([place("Mac", [server("a", "A")], "online", []), mini], none).apps).toEqual([])
})

test("what the person pins or takes away changes the row at once, and leaves the Apps of a computer that is away", () => {
  const servers = [server("a", "A"), server("b", "B")]
  const mini = place("Mini", [server("m", "M")])
  const none = rowOf([place("Mac", servers, "online", [])], undefined)
  expect(words(rowOf([place("Mac", servers, "online", ["b"])], none).apps)).toEqual(["B/"])
  const both = rowOf([place("Mac", servers), mini], undefined)
  const away = place("Mini", [server("m", "M")], "offline")
  expect(words(rowOf([place("Mac", servers, "online", ["a"]), away], both).apps)).toEqual(["A/", "M/"])
})

test("an app keeps its old title while away and takes the new one in the same place on return", () => {
  const before = pinnedBy([place("Mac", [server("a", "A"), server("b", "B")])])
  const now = pinnedBy([place("Mac", [server("b", "New B")])])
  expect(words(refreshed(before, now))).toEqual(["A/", "New B/"])
})
