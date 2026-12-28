import { fileDiff } from "@veynode/ui"
import { expect, test } from "bun:test"

import { anchorOf, messageOf, placeIn, wordsOf } from "./comments"

const diff = (before: string[], now: string[]) => fileDiff(before.join("\n"), now.join("\n")).lines
const placeOf = (lines: ReturnType<typeof diff>, text: string, kind: string) =>
  lines.findIndex((line) => line.text === text && line.kind === kind)

const before = ["a", "}", "b", "}", "c"]
const now = ["a", "}", "new", "}", "c"]
const lines = diff(before, now)

test("a comment stays with its line when the file changes elsewhere, and once the line is committed", () => {
  const anchor = anchorOf(lines, placeOf(lines, "new", "add"))
  const later = diff(before, ["0", "0", ...now])
  expect(later[placeIn(later, anchor)!]).toMatchObject({ kind: "add", newNo: 5, text: "new" })
  const committed = diff(now, [...now, "d"])
  expect(committed[placeIn(committed, anchor)!]).toMatchObject({ kind: "context", newNo: 3 })
})

test("of lines that read the same it is the one with the same lines around it", () => {
  // The second bracket.
  const anchor = anchorOf(
    lines,
    lines.findLastIndex(({ text }) => text === "}"),
  )
  const later = diff(before, ["x", "}", ...now])
  expect(later[placeIn(later, anchor)!]).toMatchObject({ newNo: 6 })
})

test("a removed line is only looked for among the removed", () => {
  const anchor = anchorOf(lines, placeOf(lines, "b", "del"))
  expect(anchor).toMatchObject({ removed: true, no: 3 })
  expect(placeIn(lines, anchor)).toBe(placeOf(lines, "b", "del"))
  // It is back.
  expect(placeIn(diff(before, [...before, "d"]), anchor)).toBeUndefined()
})

test("a line that is gone is nowhere, and a bracket elsewhere is not taken for it", () => {
  expect(placeIn(diff(before, ["a", "}", "other", "}", "c"]), anchorOf(lines, placeOf(lines, "new", "add")))).toBe(
    undefined,
  )
  const bracket = anchorOf(lines, placeOf(lines, "}", "context"))
  expect(placeIn(diff([], ["q", "}", "r"]), bracket)).toBeUndefined()
})

test("the agent gets each comment under its line, whatever is in that", () => {
  const line = { removed: false, text: "  say(```hi```)", no: 3, before: null, after: null }
  expect(
    messageOf([
      { path: "b.ts", line: { ...line, text: "", removed: true }, no: 3, words: "Keep it" },
      { path: "a.ts", line, no: 7, words: "Why?" },
      { path: "c.ts", line: { ...line, text: "x" }, no: undefined, words: "Gone?" },
    ]),
  ).toBe(
    [
      "Please address my 3 comments on the changes:",
      "`a.ts:7`\n````\nsay(```hi```)\n````\nWhy?",
      "`b.ts`, removed line 3\nKeep it",
      "`c.ts`, line 3 before it changed\n```\nx\n```\nGone?",
    ].join("\n\n"),
  )
})

test("a comment whose field was only emptied still says what it did", () => {
  const comment = { id: "1", scope: "uncommitted" as const, path: "a.ts", line: anchorOf(lines, 0), words: "Why?" }
  expect([undefined, "", " ", "How?"].map((draft) => wordsOf({ ...comment, draft }))).toEqual([
    "Why?",
    "Why?",
    "Why?",
    "How?",
  ])
})
