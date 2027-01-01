import type { BenchTab } from "@veynode/protocol"
import { afterEach, expect, spyOn, test } from "bun:test"

import { nodes } from "../../data/node"
import type { Place } from "../../data/nodes"
import { closeTabs } from "./close-tabs"
import { openFar, reopenFar } from "./far"

/** Two computers, each with a Global and a chat: `mac-global`, `mac-chat`. `fails`: the one that opens nothing. */
function computers(fails?: string) {
  const asked: unknown[][] = []
  const place = (name: string) =>
    ({
      name,
      node: {
        has: (id: string) => id.startsWith(`${name}-`),
        closeTabs: async (...params: unknown[]) => void asked.push([name, "close", ...params]),
        request: async (method: string, params: unknown) => {
          if (fails === name) throw new Error("Not connected")
          asked.push([name, method, params])
          return `${name}-tab`
        },
      },
    }) as unknown as Place
  const places = [place("mac"), place("ubuntu")]
  const spy = spyOn(nodes, "of").mockImplementation((id) => places.find(({ node }) => node.has(id)) ?? places[0]!)
  restore = () => spy.mockRestore()
  return { asked, mac: places[0]! }
}
let restore = () => {}
afterEach(() => restore())

const wanted = { sessionId: "mac-chat", kind: "far", of: "ubuntu-global", name: "ubuntu", instead: "blank" } as const
const far: BenchTab = { id: "far", kind: "far", of: "ubuntu-global", name: "ubuntu", is: "web", tab: "ubuntu-tab" }

test("a page of another computer is opened there, and then beside the chat", async () => {
  const { asked } = computers()
  expect(await openFar({ ...wanted, what: { kind: "web", url: "http://localhost:3000/" } })).toBe("mac-tab")
  expect(asked).toEqual([
    ["ubuntu", "bench/open", { sessionId: "ubuntu-global", kind: "web", url: "http://localhost:3000/" }],
    ["mac", "bench/open", { ...wanted, is: "web", tab: "ubuntu-tab" }],
  ])
})

test("one that did not get beside the chat does not stay on the other computer", async () => {
  const { asked } = computers("mac")
  await expect(openFar({ ...wanted, what: { kind: "terminal" } })).rejects.toThrow("Not connected")
  expect(asked.at(-1)).toEqual(["ubuntu", "close", "ubuntu-global", ["ubuntu-tab"]])
})

test("it is closed and comes back on both computers", async () => {
  const { asked, mac } = computers()
  closeTabs([{ place: mac, sessionId: "mac-chat", tabs: [far] }])
  await reopenFar(far)
  expect(asked).toEqual([
    ["mac", "close", "mac-chat", ["far"]],
    ["ubuntu", "close", "ubuntu-global", ["ubuntu-tab"]],
    ["ubuntu", "bench/reopen", { sessionId: "ubuntu-global", tabId: "ubuntu-tab" }],
  ])
})
