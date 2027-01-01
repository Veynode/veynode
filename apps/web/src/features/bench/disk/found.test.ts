import { expect, test } from "bun:test"

import type { Place } from "../../../data/nodes"
import { byNearness, filesByRank, type FoundFile } from "./found"

const file = (id: string): FoundFile => {
  const [on = "", path = ""] = id.split(" ")
  return { id, place: { id: on } as Place, path, folder: false }
}

test("what is in the folder is apart from the rest, each once and in its order", () => {
  const found = ["mini /code/a", "mac /old/a", "mac /code/x/a", "mac /codes/a", "mac /code/a", "mac /code/x/a"].map(
    file,
  )
  const { near, far } = byNearness(found, ({ place, path }) => place.id === "mac" && path.startsWith("/code/"))
  expect(near.map(({ id }) => id)).toEqual(["mac /code/x/a", "mac /code/a"])
  expect(far.map(({ id }) => id)).toEqual(["mini /code/a", "mac /old/a", "mac /codes/a"])
})

test("file matches alternate by rank and keep computer order even when one is still looking", () => {
  const places = ["a", "b", "c"].map((id) => ({ id }) as Place)
  const all = [
    { data: { found: [{ path: "/a" }, { path: "/b" }, { path: "/c" }], more: false } },
    { data: undefined },
    { data: { found: [{ path: "/folder", folder: true as const }, { path: "/d" }], more: true } },
  ]
  expect(filesByRank(places, all)).toEqual([
    file("a /a"),
    { ...file("c /folder"), folder: true },
    file("a /b"),
    file("c /d"),
    file("a /c"),
  ])
})
