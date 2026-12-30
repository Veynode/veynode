import { EditorSelection, EditorState, type StateCommand } from "@codemirror/state"
import { expect, test } from "bun:test"

import { changeBetween } from "./CodeDesk"
import { deskKeys, duplicate, joinLines, lineAbove, selectAllAlike, sortLines, splitIntoLines } from "./desk-keys"

/** `|` is a cursor, and what is selected stands between `[` and `]`. */
function run(command: StateCommand, marked: string): string {
  const ranges: [number, number][] = []
  let doc = ""
  let from = 0
  for (const sign of marked) {
    if (sign === "|") ranges.push([doc.length, doc.length])
    else if (sign === "[") from = doc.length
    else if (sign === "]") ranges.push([from, doc.length])
    else doc += sign
  }
  let state = EditorState.create({
    doc,
    selection: EditorSelection.create(ranges.map(([a, b]) => EditorSelection.range(a, b))),
    extensions: EditorState.allowMultipleSelections.of(true),
  })
  command({ state, dispatch: (one) => void (state = one.state) })
  let text = state.doc.toString()
  for (const { from, to, empty } of state.selection.ranges.toReversed())
    text = empty
      ? `${text.slice(0, from)}|${text.slice(from)}`
      : `${text.slice(0, from)}[${text.slice(from, to)}]${text.slice(to)}`
  return text
}

const keyOf = (key: string, path: string, step = "  "): StateCommand => {
  const keys = deskKeys({ path, step, isProse: path.endsWith(".md"), onSave: () => {}, onLine: () => {} })
  return keys.find((one) => one.key === key)!.run as unknown as StateCommand
}

test("a selection becomes one in each line, and a word all like it, but not inside of others", () => {
  expect(run(splitIntoLines, "a[b\ncd\n]e")).toBe("a[b]\n[cd]\ne")
  expect(run(selectAllAlike, "on|e\none two\nones one")).toBe("[one]\n[one] two\nones [one]")
  expect(run(selectAllAlike, "[one]s one")).toBe("[one]s [one]")
})

test("lines are duplicated, joined, sorted and begun at every cursor", () => {
  expect(run(duplicate, "a|b\nc|d")).toBe("ab\na|b\ncd\nc|d")
  expect(run(duplicate, "x[ab]")).toBe("xab[ab]")
  expect(run(joinLines, "a|\n   b\nc")).toBe("a| b\nc")
  expect(run(joinLines, "[a  \n  \n  b\nc]")).toBe("[a b c]")
  expect(run(joinLines, "a|")).toBe("a|")
  expect(run(sortLines, "c|\na\nb\n").replace("|", "")).toBe("a\nb\nc\n")
  expect(run(lineAbove, "  a|\n  b|")).toBe("  |\n  a\n  |\n  b")
})

test("Return goes on as far in at every cursor, opens a block, and goes on with a list", () => {
  expect(run(keyOf("Enter", "a.ts"), "  a|\nb {|}")).toBe("  a\n  |\nb {\n  |\n}")
  expect(run(keyOf("Enter", "a.md"), "- a|\n- b|")).toBe("- a\n- |\n- b\n- |")
})

test("Tab is a step at the cursors, and moves selected lines and the points of a list", () => {
  expect(run(keyOf("Tab", "a.py", "    "), "a|b|")).toBe("a    |b    |")
  expect(run(keyOf("Tab", "a.md"), "- a|")).toBe("  - a|")
})

test("what somebody else changed is put in as that change alone", () => {
  expect(changeBetween("abcd", "abXcd")).toEqual({ from: 2, to: 2, insert: "X" })
  expect(changeBetween("aaa", "aa")).toEqual({ from: 2, to: 3, insert: "" })
})
