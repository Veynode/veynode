import {
  addCursorAbove,
  addCursorBelow,
  cursorMatchingBracket,
  defaultKeymap,
  deleteLine,
  historyKeymap,
  indentLess,
  indentMore,
  insertBlankLine,
  insertNewlineAndIndent,
  moveLineDown,
  moveLineUp,
  selectLine,
  selectMatchingBracket,
  simplifySelection,
  toggleBlockComment,
  toggleComment,
} from "@codemirror/commands"
import { SearchCursor, selectNextOccurrence } from "@codemirror/search"
import {
  CharCategory,
  type ChangeSpec,
  EditorSelection,
  type EditorState,
  type SelectionRange,
  type StateCommand,
  type TransactionSpec,
} from "@codemirror/state"
import type { KeyBinding } from "@codemirror/view"

import { onReturnInCode } from "./code-indent"
import { type Change, onReturn } from "./list-keys"

/** The keys and what they do of an editor for a keyboard and a mouse, as people know them from Sublime Text. */

const command =
  (make: (state: EditorState) => TransactionSpec | undefined, userEvent: string): StateCommand =>
  ({ state, dispatch }) => {
    if (state.readOnly) return false
    const made = make(state)
    // Also then the keys are not the browser's.
    if (made) dispatch(state.update(made, { scrollIntoView: true, userEvent }))
    return true
  }

const linesIn = ({ doc }: EditorState, { from, to }: SelectionRange) => {
  const first = doc.lineAt(from)
  const last = doc.lineAt(to)
  // One that a selection only touches is not in it.
  return { first, last: to > from && to === last.from ? doc.line(last.number - 1) : last }
}

/** A cursor in each line that is selected in, with what is selected in that. */
export const splitIntoLines = command((state) => {
  const ranges = state.selection.ranges.flatMap((range) => {
    const { first, last } = linesIn(state, range)
    return Array.from({ length: last.number - first.number + 1 }, (_, i) => {
      const line = state.doc.line(first.number + i)
      return EditorSelection.range(Math.max(line.from, range.from), Math.min(line.to, range.to))
    })
  })
  return { selection: EditorSelection.create(ranges, ranges.length - 1) }
}, "select")

/** More than this nobody writes in at once, and each is drawn. */
const MOST_CURSORS = 10_000

/** All places with what is selected, or with the word at the cursor: then only where it is a word too. */
export const selectAllAlike = command((state) => {
  const { main } = state.selection
  const word = main.empty ? state.wordAt(main.head) : main
  if (!word) return undefined
  const sought = state.sliceDoc(word.from, word.to)
  const isWord = (at: number, side: -1 | 1) => {
    const letter = side < 0 ? state.sliceDoc(Math.max(0, at - 1), at) : state.sliceDoc(at, at + 1)
    return letter !== "" && state.charCategorizer(at)(letter) === CharCategory.Word
  }
  const ranges: SelectionRange[] = []
  let first = 0
  for (const { from, to } of new SearchCursor(state.doc, sought) as Iterable<{ from: number; to: number }>) {
    if (main.empty && (isWord(from, -1) || isWord(to, 1))) continue
    if (from === word.from) first = ranges.length
    ranges.push(EditorSelection.range(from, to))
    if (ranges.length >= MOST_CURSORS) break
  }
  return ranges.length > 0 ? { selection: EditorSelection.create(ranges, first) } : undefined
}, "select")

/** What is selected once more behind itself, or without that the line. */
export const duplicate = command(
  (state) =>
    state.changeByRange((range) => {
      if (!range.empty) {
        const text = state.sliceDoc(range.from, range.to)
        return {
          changes: { from: range.to, insert: text },
          range: EditorSelection.range(range.to, range.to + text.length),
        }
      }
      const line = state.doc.lineAt(range.head)
      return {
        changes: { from: line.from, insert: line.text + state.lineBreak },
        range: EditorSelection.cursor(range.head + line.length + 1),
      }
    }),
  "input.copyline",
)

/** The lines that are selected in become one, or the line and the next. */
export const joinLines = command((state) => {
  const ends = new Set<number>()
  for (const range of state.selection.ranges) {
    const { first, last } = linesIn(state, range)
    for (let no = first.number; no < Math.max(last.number, first.number + 1); no++) ends.add(no)
  }
  const changes: ChangeSpec[] = []
  /** Where the words before the next gap end. Those of blank lines in between go with it. */
  let end = 0
  let hasWords = false
  for (const no of [...ends].toSorted((a, b) => a - b)) {
    if (no >= state.doc.lines) continue
    const [line, next] = [state.doc.line(no), state.doc.line(no + 1)]
    if (!ends.has(no - 1)) {
      end = line.from + line.text.trimEnd().length
      hasWords = end > line.from
    }
    const words = next.text.trimStart()
    if (!words && ends.has(no + 1)) continue
    changes.push({ from: end, to: next.to - words.length, insert: words && hasWords ? " " : "" })
    end = next.from + next.text.trimEnd().length
    hasWords ||= words !== ""
  }
  return changes.length > 0 ? { changes } : undefined
}, "input")

export const lineAbove = command(
  (state) =>
    state.changeByRange((range) => {
      const line = state.doc.lineAt(range.from)
      const indent = /^[ \t]*/.exec(line.text)![0]
      return {
        changes: { from: line.from, insert: indent + state.lineBreak },
        range: EditorSelection.cursor(line.from + indent.length),
      }
    }),
  "input",
)

/** The lines that are selected in by their letters, or all of the file. */
export const sortLines = command((state) => {
  const { doc, selection } = state
  const chosen = selection.ranges.filter(({ empty }) => !empty)
  const parts = chosen.length > 0 ? chosen.map((range) => linesIn(state, range)) : [{ first: doc.line(1), last: doc }]
  const changes = parts.flatMap(({ first, last }) => {
    const [from, to] = [first.from, "from" in last ? last.to : last.length]
    const text = state.sliceDoc(from, to)
    // The empty line at the end of a file stays there.
    const isEnded = !("from" in last) && text.endsWith("\n")
    const lines = (isEnded ? text.slice(0, -1) : text).split("\n")
    const insert = lines.toSorted((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join("\n") + (isEnded ? "\n" : "")
    return insert === text ? [] : [{ from, to, insert }]
  })
  return changes.length > 0 ? { changes } : undefined
}, "move.line")

/** At each cursor what `make` says, or else a new line. Where it says nothing at any, `usual`. */
const atEach =
  (make: (text: string, from: number, to: number) => Change | undefined, usual: StateCommand): StateCommand =>
  (target) => {
    const { state, dispatch } = target
    const text = state.doc.toString()
    if (state.selection.ranges.every(({ from, to }) => make(text, from, to) === undefined)) return usual(target)
    const made = state.changeByRange(({ from, to }) => {
      const at = from + 1
      const change = make(text, from, to) ?? { from, to, insert: "\n", caret: [at, at] as const }
      return {
        changes: { from: change.from, to: change.to, insert: change.insert },
        range: EditorSelection.range(...change.caret),
      }
    })
    dispatch(state.update(made, { scrollIntoView: true, userEvent: "input" }))
    return true
  }

/** Moves lines in that are selected, and the points of a list. Elsewhere it is so much space. */
const tab =
  (step: string, isProse: boolean): StateCommand =>
  (target) => {
    const { state, dispatch } = target
    const isPoint = (range: SelectionRange) =>
      isProse && /^\s*(?:[-*+]|\d+[.)])\s/.test(state.doc.lineAt(range.head).text)
    if (state.selection.ranges.some((range) => !range.empty || isPoint(range))) return indentMore(target)
    dispatch(state.update(state.replaceSelection(step), { scrollIntoView: true, userEvent: "input" }))
    return true
  }

/** On a Mac this goes to the next chat that waits; and there is no tree of the code here to go by. */
const NOT_OURS = new Set(["Shift-Mod-k", "Mod-i", "Mod-Alt-\\"])

type Options = { path: string; step: string; isProse: boolean; onSave: () => void; onLine: () => void }

/** The first that does something with a key has it. */
export function deskKeys({ path, step, isProse, onSave, onLine }: Options): KeyBinding[] {
  const does = (what: () => void) => () => {
    what()
    return true
  }
  const newLine = (text: string, from: number, to: number) =>
    (isProse ? onReturn(text, from, to) : undefined) ?? onReturnInCode(text, from, to, path, step)
  return [
    { key: "Mod-s", run: does(onSave), preventDefault: true },
    { key: "Ctrl-g", run: does(onLine), preventDefault: true },
    { key: "Escape", run: simplifySelection, stopPropagation: true },
    { key: "Enter", run: atEach(newLine, insertNewlineAndIndent) },
    { key: "Tab", run: tab(step, isProse), shift: indentLess },

    { key: "Mod-d", run: selectNextOccurrence, preventDefault: true },
    { key: "Alt-F3", mac: "Ctrl-Mod-g", run: selectAllAlike, preventDefault: true },
    { key: "Shift-Mod-l", run: splitIntoLines, preventDefault: true },
    {
      ...{ key: "Ctrl-Alt-ArrowUp", mac: "Ctrl-Shift-ArrowUp", linux: "Shift-Alt-ArrowUp" },
      ...{ run: addCursorAbove, preventDefault: true },
    },
    {
      ...{ key: "Ctrl-Alt-ArrowDown", mac: "Ctrl-Shift-ArrowDown", linux: "Shift-Alt-ArrowDown" },
      ...{ run: addCursorBelow, preventDefault: true },
    },

    { key: "Ctrl-Shift-ArrowUp", mac: "Ctrl-Mod-ArrowUp", run: moveLineUp, preventDefault: true },
    { key: "Ctrl-Shift-ArrowDown", mac: "Ctrl-Mod-ArrowDown", run: moveLineDown, preventDefault: true },
    { key: "Mod-l", run: selectLine, preventDefault: true },
    { key: "Shift-Mod-d", run: duplicate, preventDefault: true },
    { key: "Ctrl-Shift-k", run: deleteLine, preventDefault: true },
    { key: "Mod-j", run: joinLines, preventDefault: true },
    { key: "Mod-Enter", run: insertBlankLine, shift: lineAbove, preventDefault: true },
    { key: "F9", mac: "F5", run: sortLines, preventDefault: true },
    { key: "Mod-]", run: indentMore, preventDefault: true },
    { key: "Mod-[", run: indentLess, preventDefault: true },
    { key: "Mod-/", run: toggleComment, preventDefault: true },
    { key: "Alt-Mod-/", run: toggleBlockComment, preventDefault: true },
    { key: "Ctrl-m", run: cursorMatchingBracket, shift: selectMatchingBracket, preventDefault: true },

    ...historyKeymap,
    ...defaultKeymap.filter(({ key }) => key === undefined || !NOT_OURS.has(key)),
  ]
}

const SLASHES = { line: "//", block: { open: "/*", close: "*/" } }
const TAGS = { block: { open: "<!--", close: "-->" } }
const COMMENTS: [RegExp, { line?: string; block?: { open: string; close: string } }][] = [
  [/\.(css)$/i, { block: SLASHES.block }],
  [/\.(html?|svg|xml|vue|md|mdx|markdown)$/i, TAGS],
  [/\.(sql|lua|hs)$/i, { line: "--" }],
  [
    /\.(py|rb|sh|bash|zsh|ya?ml|toml|ini|conf|env|r|pl)$|(^|\/)(\.\w+ignore|\.env[^/]*|Makefile|Dockerfile)$/i,
    { line: "#" },
  ],
]
/** How a comment is written in this file. */
export const commentsIn = (path: string) => COMMENTS.find(([files]) => files.test(path))?.[1] ?? SLASHES
