import {
  acceptCompletion,
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completeAnyWord,
  type CompletionContext,
  completionKeymap,
} from "@codemirror/autocomplete"
import { history } from "@codemirror/commands"
import { bracketMatching, indentUnit } from "@codemirror/language"
import { highlightSelectionMatches } from "@codemirror/search"
import { EditorState, Transaction } from "@codemirror/state"
import {
  crosshairCursor,
  drawSelection,
  dropCursor,
  EditorView,
  keymap,
  placeholder as placeholderOf,
  rectangularSelection,
} from "@codemirror/view"
import {
  type CSSProperties,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react"

import { useCodeTheme } from "./code-theme"
import { stepOf } from "./code-indent"
import { type CodeEditorProps, isMarkdown } from "./CodeEditor"
import { deskColours, inTheme } from "./desk-colours"
import { commentsIn, deskKeys } from "./desk-keys"
import { languageOf } from "./highlight"

/** Over the first line, as in `CodeEditor`. */
const PADDING = 8
/** Its `tab-size` in diff.css. */
const TAB = 4

/** The words of the file itself, without the one being written, which stands at each of several cursors. */
async function wordsOf(context: CompletionContext) {
  const found = await completeAnyWord(context)
  if (!found) return null
  const written = context.state.sliceDoc(found.from, context.pos)
  return { ...found, options: found.options.filter(({ label }) => label !== written) }
}

const lined = (text: string) => text.replace(/\r\n?/g, "\n")

/** What is another in the second text, as one change. */
export function changeBetween(before: string, now: string): { from: number; to: number; insert: string } {
  const least = Math.min(before.length, now.length)
  let start = 0
  while (start < least && before[start] === now[start]) start++
  let end = 0
  while (end < least - start && before[before.length - 1 - end] === now[now.length - 1 - end]) end++
  return { from: start, to: before.length - end, insert: now.slice(start, now.length - end) }
}

/**
 * `CodeEditor` for a keyboard and a mouse: with several cursors, and the keys of Sublime Text (desk-keys.ts). The same
 * lines in the same places. What it is made of is large, so it is no part of the package's index.
 */
export function CodeDesk(props: CodeEditorProps & { /** ⌃G: the person wants to go to a line. */ onLine: () => void }) {
  const { label, value, path = "notes.md", placeholder, ref, handle, place, onPlace } = props
  const theme = useCodeTheme()
  const box = useRef<HTMLDivElement>(null)
  /** Between two lines that show how far in the code is, in letters. */
  const [guide] = useState(() => {
    const step = stepOf(value, path)
    return step === "\t" ? TAB : step.length
  })
  const desk = useRef<EditorView>(null)
  /** What was told or heard last. */
  const last = useRef(value)
  const changed = useEffectEvent((text: string) => {
    last.current = text
    props.onChange(text)
  })
  const save = useEffectEvent(() => props.onSave())
  const line = useEffectEvent(() => props.onLine())

  const open = useEffectEvent((parent: HTMLElement) => {
    const isProse = isMarkdown(path)
    const step = stepOf(value, path)
    const brackets = isProse ? ["(", "[", "{", "`"] : ["(", "[", "{", "'", '"', "`"]
    const extension = path.split(".").pop()!.toLowerCase()
    const view = new EditorView({
      parent,
      state: EditorState.create({
        doc: value,
        extensions: [
          history(),
          drawSelection(),
          dropCursor(),
          EditorState.allowMultipleSelections.of(true),
          EditorState.tabSize.of(TAB),
          indentUnit.of(step),
          EditorState.languageData.of(() => [{ commentTokens: commentsIn(path), closeBrackets: { brackets } }]),
          closeBrackets(),
          bracketMatching(),
          rectangularSelection(),
          crosshairCursor(),
          highlightSelectionMatches({ highlightWordAroundCursor: false, minSelectionLength: 2 }),
          isProse ? [] : autocompletion({ override: [wordsOf], icons: false }),
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({
            ...{ "aria-label": label, spellcheck: "false", autocorrect: "off", autocapitalize: "off" },
          }),
          placeholder ? placeholderOf(placeholder) : [],
          deskColours(extension, languageOf(path) !== undefined, theme?.source),
          keymap.of([
            { key: "Tab", run: acceptCompletion },
            ...completionKeymap,
            ...closeBracketsKeymap,
            ...deskKeys({ path, step, isProse, onSave: () => save(), onLine: () => line() }),
          ]),
          EditorView.updateListener.of(({ docChanged, state, transactions }) => {
            if (docChanged && !transactions.every((one) => one.annotation(Transaction.remote)))
              changed(state.doc.toString())
          }),
        ],
      }),
    })
    const area = parent.closest('[data-slot="code-scroll"]')
    if (place && area) {
      const { from } = view.state.doc.line(Math.min(place.line, view.state.doc.lines))
      area.scrollTop = view.lineBlockAt(from).top + PADDING - place.top
      view.dispatch({ effects: EditorView.scrollIntoView(from, { y: "start", yMargin: place.top }) })
      // Before it is seen.
      view.coordsAtPos(from)
    }
    return { view, area }
  })
  const scrolled = useEffectEvent((view: EditorView, area: Element) => {
    if (area.clientHeight === 0) return
    const from = Math.max(0, area.getBoundingClientRect().top - view.documentTop)
    const first = view.lineBlockAtHeight(from)
    onPlace?.({ line: view.state.doc.lineAt(first.from).number, top: first.top - from })
  })
  useLayoutEffect(() => {
    const { view, area } = open(box.current!)
    desk.current = view
    const onScroll = () => area && scrolled(view, area)
    area?.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      area?.removeEventListener("scroll", onScroll)
      desk.current = null
      view.destroy()
    }
  }, [path])

  useImperativeHandle(
    ref,
    () => ({
      focus: () => desk.current?.focus(),
      setSelectionRange: (from, to) => {
        const most = desk.current?.state.doc.length ?? 0
        desk.current?.dispatch({ selection: { anchor: Math.min(from ?? 0, most), head: Math.min(to ?? 0, most) } })
      },
    }),
    [],
  )
  useImperativeHandle(
    handle,
    () => ({
      topOf: (no) => {
        const view = desk.current
        return view ? view.lineBlockAt(view.state.doc.line(Math.min(no, view.state.doc.lines)).from).top : 0
      },
      replace: (places, insert) => {
        const view = desk.current
        view?.dispatch({
          changes: places.map(({ line, from, to }) => {
            const start = view.state.doc.line(line).from
            return { from: start + from, to: start + to, insert }
          }),
          userEvent: "input.replace",
        })
      },
      goTo: (no) => {
        const view = desk.current
        if (!view) return
        const { from } = view.state.doc.line(Math.max(1, Math.min(no, view.state.doc.lines)))
        view.dispatch({
          selection: { anchor: from },
          effects: EditorView.scrollIntoView(from, { y: "center" }),
        })
        view.focus()
      },
    }),
    [],
  )

  useLayoutEffect(() => {
    const view = desk.current
    if (!view || last.current === value) return
    last.current = value
    const changes = changeBetween(view.state.doc.toString(), lined(value))
    if (changes.from === changes.to && !changes.insert) return
    // Somebody else's: ⌘Z takes back what the person wrote.
    view.dispatch({ changes, annotations: [Transaction.remote.of(true), Transaction.addToHistory.of(false)] })
  }, [value])
  const source = theme?.source
  const isFirst = useRef(true)
  useEffect(() => {
    if (!isFirst.current) desk.current?.dispatch({ effects: inTheme(source) })
    isFirst.current = false
  }, [source])

  return (
    <div
      ref={box}
      data-slot="code-desk"
      data-keyboard-field=""
      data-prose={isMarkdown(path) ? "" : undefined}
      style={{ "--step": guide } as CSSProperties}
    />
  )
}
