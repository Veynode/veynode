import { expect, test } from "bun:test"

import { visit } from "./trail"

const at = (path: string) => ({ on: "main", path })

test("a new folder forgets what was gone back from, and the one that is shown already changes nothing", () => {
  const two = visit(visit(undefined, at("/a")), at("/b"))
  const back = { ...two, at: 0 }
  expect(visit(back, at("/a"))).toBe(back)
  expect(visit(back, at("/c"))).toEqual({ all: [at("/a"), at("/c")], at: 1 })
})
