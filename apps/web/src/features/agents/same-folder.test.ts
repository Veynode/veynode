import type { Session } from "@veynode/protocol"
import { expect, test } from "bun:test"

import { nothingYet } from "../../data/node-view"
import type { Place } from "../../data/nodes"
import { sameFolder } from "./same-folder"

const session = (id: string) => ({ id, title: id }) as Session
const a = session("a")
const b = session("b")
const home = {
  id: "home",
  name: "Home",
  view: { ...nothingYet, status: "online" },
} as unknown as Place
const withView = (view: Partial<Place["view"]>): Place => ({ ...home, view: { ...home.view, ...view } })
/** All made anew, as the list does. */
const props = (place = home, inside = [a, b], isPinned = false) => ({
  folder: {
    key: "one",
    place: isPinned ? undefined : place,
    placeOf: () => place,
    inside: [...inside],
    under: new Map<string, string>(),
    today: "Mon",
  },
  shown: [...inside],
  ids: inside.map(({ id }) => id),
  unfolded: new Set<string>(),
  used: new Map<string, Place>(),
  pulls: {},
  closed: false,
})

test("a folder is the same while only other chats change", () => {
  const before = props()
  expect(sameFolder(before, props())).toBe(true)
  expect(sameFolder(before, { ...props(), unfolded: new Set(["c"]), used: new Map([["c", home]]) })).toBe(true)
})

test("a folder is another one with any change that it shows", () => {
  const before = props()
  expect(sameFolder(before, props(home, [{ ...a }, b]))).toBe(false)
  expect(sameFolder(before, props(home, [b, a]))).toBe(false)
  expect(sameFolder(before, props(home, [a]))).toBe(false)
  expect(sameFolder(before, props(withView({ status: "offline" as never })))).toBe(false)
  expect(sameFolder(before, props(withView({ folderIcons: {} })))).toBe(false)
  expect(sameFolder(before, props({ ...home, name: "Studio" }))).toBe(false)
  expect(sameFolder(before, { ...props(), closed: true })).toBe(false)
  expect(sameFolder(before, { ...props(), unfolded: new Set(["a"]) })).toBe(false)
  expect(sameFolder(before, { ...props(), used: new Map([["a", home]]) })).toBe(false)
  const { folder } = before
  expect(sameFolder(before, { ...before, folder: { ...folder, under: new Map([["b", "a"]]) } })).toBe(false)
  expect(sameFolder(before, { ...before, folder: { ...folder, today: "Tue" } })).toBe(false)
  // Pinned ones have no computer in common.
  const pinned = props(home, [a, b], true)
  expect(sameFolder(pinned, props(home, [a, b], true))).toBe(true)
  expect(sameFolder(pinned, props(withView({ status: "offline" as never }), [a, b], true))).toBe(false)
})
