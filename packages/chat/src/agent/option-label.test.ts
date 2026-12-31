import type { PermissionOption } from "@veynode/protocol"
import { expect, test } from "bun:test"

import { answersOf, labelOf } from "./option-label"

/* The sentences are those of the adapters of Claude Code and Codex. */

test("a command that the card shows is not said again", () => {
  expect(labelOf("Yes, and don't ask again for git status commands", "git status")).toBe(
    "Always allow commands like this",
  )
  const long = "bun test | sort -u | head -n 40"
  expect(labelOf(`Yes, and don't ask again for commands that start with \`${long}\``, long)).toBe(
    "Always allow commands like this",
  )
})

test("any other scope stays", () => {
  expect(labelOf("Yes, and don't ask again for git commands", "git status")).toBe("Always allow git commands")
  expect(labelOf("Yes, and don't ask again for commands that start with `git`", "git status")).toBe(
    "Always allow commands that start with `git`",
  )
  expect(labelOf("Yes, and don't ask again for this command in this session", "git status")).toBe(
    "Always allow this command in this session",
  )
  expect(labelOf("Yes, and don't ask again for bun.sh")).toBe("Always allow bun.sh")
})

test("words that are not known stay as they are", () => {
  for (const name of ["Yes", "Yes, and always allow access to src/ from this project", "Always allow", "No"])
    expect(labelOf(name, "git status")).toBe(name)
})

const option = (name: string, kind: PermissionOption["kind"]) => ({ optionId: name, name, kind })
const labels = (names: PermissionOption[]) => answersOf(names).shown.map(({ label }) => label)

test("yes stands at the end beside no, and yes for good apart from them", () => {
  const options = [
    option("Yes", "allow_once"),
    option("Yes, and don't ask again for git commands", "allow_always"),
    option("No", "reject_once"),
  ]
  expect(labels(options)).toEqual(["Always allow git commands", "Deny", "Allow"])
  expect(answersOf(options)).toMatchObject({ apart: 1, isPair: true })
})

test("where yes for good is the only yes, it is the main one", () => {
  const options = [option("In this chat", "allow_always"), option("Decline", "reject_once")]
  expect(labels(options)).toEqual(["Decline", "In this chat"])
  expect(answersOf(options).apart).toBe(0)
})

test("a lone plain no keeps its word", () => {
  const options = [option("Yes, enter plan mode", "allow_once"), option("No", "reject_once")]
  expect(labels(options)).toEqual(["No", "Yes, enter plan mode"])
})

test("a no of many words does not fit into half of a phone", () => {
  const options = [option("Yes", "allow_once"), option("No, keep planning", "reject_once")]
  expect(answersOf(options).isPair).toBe(false)
})
