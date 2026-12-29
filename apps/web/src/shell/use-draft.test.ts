import { expect, test } from "bun:test"

import { unsent } from "../data/unsent"
import { drafts } from "./use-draft"

const FIRST = { name: "", target: "there already" }

test("a form that was left has what was changed in it, until it is sent", () => {
  drafts.change("server a", { name: "One" })
  expect(drafts.of("server a", FIRST)).toEqual({ name: "One", target: "there already" })
  expect(drafts.of("server b", FIRST)).toEqual(FIRST)
  drafts.drop("server a")
  expect(drafts.of("server a", FIRST)).toEqual(FIRST)
})

test("nothing of it is left once everything is to go", () => {
  drafts.change("server a", { name: "One" })
  unsent.clear()
  expect(drafts.of("server a", FIRST)).toEqual(FIRST)
})
