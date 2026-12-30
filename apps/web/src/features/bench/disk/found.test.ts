import { expect, test } from "bun:test"

import type { Place } from "../../../data/nodes"
import { byNearness, type FoundFile } from "./found"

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
