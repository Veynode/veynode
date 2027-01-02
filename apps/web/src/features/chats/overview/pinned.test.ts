import { expect, test } from "bun:test"
import { type McpServerInfo, PINNED_TOOLS_SINCE, PROTOCOL_VERSION, type PinnedTool } from "@veynode/protocol"

import type { Place } from "../../../data/nodes"
import { appsOf, type Card, changesFor, inPlace, pinnedIn, sameCards, startOf, staying } from "./pinned"

const server = (name: string, title: string, more: Partial<McpServerInfo> = {}): McpServerInfo => ({
  name,
  target: "",
  pairs: [],
  status: "off",
  entries: [{ tool: "open", title, alone: true }],
  ...more,
})
type Has = { servers?: McpServerInfo[]; apps?: string[]; tools?: PinnedTool[]; status?: string; protocol?: number }
const place = (
  name: string,
  { servers = [], apps = [], tools, status = "online", protocol = PROTOCOL_VERSION }: Has = {},
) =>
  ({
    id: name,
    name,
    view: {
      status,
      protocol,
      servers,
      webEngines: { found: [] },
      global: { session: { id: `global ${name}`, cwd: "/home" }, bench: { tabs: [] } },
      config: { pinnedApps: apps.map((one) => ({ server: one, tool: "open" })), pinnedTools: tools },
    },
  }) as unknown as Place

const keys = (cards: Card[]) => cards.map(({ key }) => key)
const shown = (places: Place[], chats: string[] = []) => keys(pinnedIn(places, chats, startOf(places)))

test("only Apps that can be opened now and without a chat are there, each told from the others", () => {
  const servers = [
    server("a", "A"),
    server("b", "B", { switchedOff: true }),
    server("c", "C", { status: "sign_in" }),
    server("d", "D", { entries: [{ tool: "open", title: "D" }] }),
    server("iOS Simulator", "Simulator"),
    server("notes", "Write"),
    server("more", "Write"),
  ]
  const words = appsOf(place("Mac", { servers })).map(({ title, detail }) => [title, detail].join("/"))
  expect(words).toEqual(["A/", "iOS Simulator/", "Write/notes", "Write/more"])
  expect(appsOf(place("Mac", { servers, status: "offline" }))).toEqual([])
})

test("until something is pinned one computer's tools are there, and an old one has none", () => {
  const [old, mac, mini] = [place("Old", { protocol: PINNED_TOOLS_SINCE - 1 }), place("Mac"), place("Mini")]
  const own = ["tool Mac disk", "tool Mac terminal", "tool Mac web"]
  expect(shown([old, mac, mini], ["x"])).toEqual(["chat x", ...own])
  expect(shown([mac, { ...mini, isHere: true }])[0]).toBe("tool Mini disk")
  expect(shown([place("Mac", { tools: [] }), mini])).toEqual([])
  const servers = [server("a", "A"), server("b", "B")]
  expect(shown([mac, place("Mini", { servers, apps: ["b", "gone", "a"] })])).toEqual([
    "app Mini b open",
    "app Mini a open",
  ])
})

test("the first change keeps the tools that were there", () => {
  const mac = place("Mac")
  const mini = place("Mini", { servers: [server("a", "A")] })
  const change = (card: Card | undefined, is: boolean, start: Place | undefined) =>
    changesFor(card as never, is, start).map((one) => [one.place.name, one.change])
  const [files] = pinnedIn([mac], [], mac)
  expect(change(files, false, mac)).toEqual([["Mac", { pinnedTools: ["terminal", "web"] }]])
  expect(change(appsOf(mini)[0], true, startOf([mac, mini]))).toEqual([
    ["Mac", { pinnedTools: ["disk", "terminal", "web"] }],
    ["Mini", { pinnedApps: [{ server: "a", tool: "open" }] }],
  ])
  const chosen = place("Mac", { tools: ["web"] })
  expect(change(pinnedIn([chosen], [], undefined)[0], false, undefined)).toHaveLength(1)
})

test("cards are where the person put them, and then only what was taken away goes", () => {
  const mac = place("Mac", { tools: ["web", "disk"] })
  const mini = place("Mini", { tools: ["terminal"] })
  const all = pinnedIn([mac, mini], ["x"], undefined)
  const before = inPlace(all, ["tool Mini terminal", "gone", "chat x"])
  expect(keys(before)).toEqual(["tool Mini terminal", "chat x", "tool Mac web", "tool Mac disk"])
  const away = place("Mini", { status: "offline" })
  const now = [place("Mac", { tools: ["disk"] }), away]
  const after = staying(before, pinnedIn(now, ["y", "x"], undefined), now)
  expect(keys(after)).toEqual(["tool Mini terminal", "chat x", "tool Mac disk", "chat y"])
  // Asked again it is the same, though the card of the one that is away is made anew. Else the page would draw without end.
  const again = staying(before, pinnedIn(now, ["y", "x"], undefined), now)
  expect(again[0]).not.toBe(after[0])
  expect(sameCards(after, again)).toBe(true)
  expect(sameCards(after, staying(before, pinnedIn([mac], ["x"], undefined), [mac]))).toBe(false)
  expect(keys(staying(before, pinnedIn([mac], ["x"], undefined), [mac]))).not.toContain("tool Mini terminal")
})
