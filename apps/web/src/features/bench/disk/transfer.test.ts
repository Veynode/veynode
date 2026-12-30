import { expect, spyOn, test } from "bun:test"
import { BROWSES_SINCE } from "@veynode/protocol"
import { getDefaultStore } from "jotai"

import { nodes } from "../../../data/node"
import type { Place } from "../../../data/nodes"
import { editOf, unsent } from "../../../data/unsent"
import { editingAtom } from "../chat/use-editing"
import { canUndo, give, redoLast, saysOfChat, saysOfStrip, undoLast } from "./transfer"

/** Whatever has been asked for by now has been done. */
const settled = () => new Promise((resolve) => setImmediate(resolve))

test("what is taken back waits for what was done after it, and comes again in its order", async () => {
  const did: string[] = []
  const moved = Promise.withResolvers<void>()
  const step = (name: string, until?: Promise<void>) => {
    const again = async () => {
      did.push(`${name} again`)
      add()
    }
    const add = () =>
      canUndo(async () => {
        await until
        did.push(`${name} back`)
      }, again)
    add()
  }
  step("folder")
  step("move", moved.promise)
  undoLast()
  undoLast()
  await settled()
  expect(did).toEqual([])
  moved.resolve()
  await settled()
  expect(did).toEqual(["move back", "folder back"])
  redoLast()
  redoLast()
  await settled()
  expect(did.slice(2)).toEqual(["folder again", "move again"])
})

test("once something could not be taken back, nothing before it is", async () => {
  const did: string[] = []
  canUndo(
    async () => void did.push("folder back"),
    async () => {},
  )
  canUndo(
    () => Promise.reject(new Error("This is not there any more")),
    async () => {},
  )
  undoLast()
  undoLast()
  await settled()
  expect(did).toEqual([])
})

test("a folder of a computer whose Veynode is older opens in no tab, and a file does", () => {
  const place = { id: "mac", name: "Mac", view: { status: "online", protocol: BROWSES_SINCE - 1 } } as Place
  using _ = spyOn(nodes, "view").mockReturnValue({ places: [place], sessions: [] })
  using _of = spyOn(nodes, "of").mockReturnValue(place)
  const held = { from: "mac", paths: ["/a"] }
  for (const chat of ["s", undefined]) {
    expect(saysOfStrip(held, ["/a"], chat)).toEqual({ says: "Update Veynode on Mac first", can: false })
    expect(saysOfStrip(held, [], chat)).toEqual({ says: "Open in a new tab", can: true })
  }
})

const makePlace = (id: string, name: string, protocol: number, device?: string): Place =>
  ({
    id,
    name,
    device,
    view: {
      status: "online",
      protocol,
      agents: [{ id: "claude", name: "Claude Code" }],
      sessions: [
        { id: `${id}-chat`, agent: "claude", cwd: "/p", title: "Chat", status: "idle", createdAt: 0, updatedAt: 0 },
        { id: `${id}-term`, cwd: "/p", title: "Shell", status: "idle", createdAt: 0, updatedAt: 0 },
      ],
      sides: [],
    },
  }) as unknown as Place

test("a chat takes files, not folders, and a terminal takes neither", () => {
  const mac = makePlace("mac", "Mac", BROWSES_SINCE)
  using _ = spyOn(nodes, "view").mockReturnValue({ places: [mac], sessions: mac.view.sessions })
  using _of = spyOn(nodes, "of").mockReturnValue(mac)
  expect(saysOfChat({ from: "mac", paths: ["/p/a.ts"] }, "mac-chat", [])).toEqual({
    says: "Give to Claude Code",
    can: true,
  })
  expect(saysOfChat({ from: "mac", paths: ["/p/src"] }, "mac-chat", ["/p/src"])).toEqual({
    says: "Only files can be added to a chat",
    can: false,
  })
  expect(saysOfChat({ from: "mac", paths: ["/p/a.ts", "/p/src"] }, "mac-chat", ["/p/src"])).toEqual({
    says: "Only files can be added to a chat",
    can: false,
  })
  expect(saysOfChat({ from: "mac", paths: ["/p/a.ts"] }, "mac-term", [])).toBeUndefined()
  expect(saysOfChat({ from: "mac", paths: ["/p/src"] }, "mac-term", ["/p/src"])).toBeUndefined()
})

test("a file goes to a chat on the same computer even when its Veynode is older, and not across computers", () => {
  const old = makePlace("old", "Old Mac", BROWSES_SINCE - 1, "dev-old")
  const fresh = makePlace("fresh", "New Mac", BROWSES_SINCE, "dev-new")
  using _ = spyOn(nodes, "view").mockReturnValue({
    places: [old, fresh],
    sessions: [...old.view.sessions, ...fresh.view.sessions],
  })
  using _of = spyOn(nodes, "of").mockImplementation((chat) => (chat.startsWith("old") ? old : fresh))
  expect(saysOfChat({ from: "old", paths: ["/p/a.ts"] }, "old-chat", [])).toEqual({
    says: "Give to Claude Code",
    can: true,
  })
  expect(saysOfChat({ from: "old", paths: ["/p/a.ts"] }, "fresh-chat", [])).toEqual({
    says: "Update Veynode on Old Mac first",
    can: false,
  })
})

test("a file given to a chat while editing a message goes to that edit, not the draft behind it", () => {
  const mac = makePlace("mac", "Mac", BROWSES_SINCE)
  using _ = spyOn(nodes, "view").mockReturnValue({ places: [mac], sessions: mac.view.sessions })
  using _of = spyOn(nodes, "of").mockReturnValue(mac)
  const store = getDefaultStore()
  unsent.clear()
  store.set(editingAtom, new Map([["mac-chat", 1]]))
  try {
    give({ from: "mac", paths: ["/p/a.ts"] }, "mac-chat")
    expect(unsent.of("mac-chat").attached).toEqual([])
    expect(unsent.of(editOf("mac-chat")).attached.map(({ content }) => content)).toEqual([
      { type: "path", path: "/p/a.ts" },
    ])
    store.set(editingAtom, new Map())
    give({ from: "mac", paths: ["/p/b.ts"] }, "mac-chat")
    expect(unsent.of("mac-chat").attached.map(({ content }) => content)).toEqual([{ type: "path", path: "/p/b.ts" }])
  } finally {
    store.set(editingAtom, new Map())
    unsent.clear()
  }
})
