import {
  type KeyboardEvent,
  memo,
  type Ref,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import { Textarea } from "../primitives/textarea"
import { coloursAt, lineSources } from "./carried-colours"
import { onReturnInCode, stepOf } from "./code-indent"
import { CodeLine } from "./CodeLine"
import type { Coloured, Token } from "./coloured"
import { languageOf } from "./highlight"
import { useCodeTheme } from "./code-theme"
import { colouredBefore, colourLater } from "./highlight-queue"
import { lineAt, movedLine, useLinePlaces } from "./line-places"
import { type Change, onReturn, onTab } from "./list-keys"

const NOTES = "notes.md"
/** Written in the letters it is read in, not in those of code. */
export const isMarkdown = (path: string) => /\.(md|mdx|markdown)$/i.test(path)

/** All of a text is coloured again, so not with every key. */
const REST_MS = 200

const extensionIn = (path: string) => path.split(".").pop()!.toLowerCase()

/** Until the text is coloured again its lines keep the colours they had. */
function useColours(path: string, text: string, lines: readonly string[]) {
  const theme = useCodeTheme()
  const [last, setLast] = useState<{ coloured: Coloured; lines: readonly string[] } | undefined>(() => {
    const coloured = colouredBefore(extensionIn(path), text, theme?.source)
    return coloured && { coloured, lines }
  })
  const isFirst = last === undefined
  useEffect(() => {
    if (!languageOf(path) || !text.trim()) return
    let live = true
    const timer = setTimeout(
      () =>
        void colourLater(extensionIn(path), text, false, theme?.source).then(
          (coloured) => live && coloured && setLast({ coloured, lines }),
        ),
      isFirst ? 0 : REST_MS,
    )
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [path, text, lines, theme, isFirst])
  return useMemo(() => last && lineSources(last.coloured, last.lines, lines), [last, lines])
}

/** A line keeps its tokens while the caret moves or somebody edits another line. */
const WrittenLine = memo(function WrittenLine({
  no,
  text,
  isNow,
  coloured,
  from,
  split,
}: {
  no: number
  text: string
  isNow: boolean
  coloured: Coloured | undefined
  from: number | undefined
  split: Token[] | undefined
}) {
  const tokens = useMemo(() => split ?? (coloured && coloursAt(coloured, from, text)), [split, coloured, from, text])
  return (
    <div data-row={no}>
      <CodeLine no={no} text={text} tokens={tokens} isNow={isNow} />
    </div>
  )
})

/** As if it was typed: the only way that can be undone with ⌘Z. */
function apply(field: HTMLTextAreaElement, change: Change | undefined): void {
  if (!change) return
  field.setSelectionRange(change.from, change.to)
  const view = field.closest('[data-slot="code-scroll"]')
  const top = view?.scrollTop
  // In one go, so that one undo takes it back.
  document.execCommand(change.insert ? "insertText" : "delete", false, change.insert)
  field.setSelectionRange(...change.caret)
  // Where text goes in also after the caret, what keeps the caret in view has looked while it was still behind that
  // text, and scrolled a line further than it has to. It looks again, from where the view was.
  if (!view || change.caret[1] >= change.from + change.insert.length) return
  view.scrollTop = top!
  field.dispatchEvent(new Event("input", { bubbles: true }))
}

/** Where a place in a text is once that is another one, as far as what is before or after it is still the same. */
function moved(at: number, before: string, now: string): number {
  if (before.slice(0, at) === now.slice(0, at)) return at
  const after = before.length - at
  if (after === 0 || before.slice(at) === now.slice(now.length - after)) return Math.max(0, now.length - after)
  return Math.min(at, now.length)
}

/** The first line in view, from 1, and how far below the start of the view it begins, in px. */
type LinePlace = { line: number; top: number }

export type CodeEditorHandle = {
  /** How far below the start of the editor a line begins, in px. */
  topOf: (line: number) => number
  /** Only `CodeDesk` has these two. Puts this in the place of others, which ⌘Z takes back at once. `line`: from 1. */
  replace?: (places: { line: number; from: number; to: number }[], insert: string) => void
  /** Has the caret there, and the line in view. */
  goTo?: (line: number) => void
}
/** What can be done with the field from outside. */
export type CodeField = Pick<HTMLTextAreaElement, "focus" | "setSelectionRange">

export type CodeEditorProps = {
  label: string
  value: string
  /** Tells how it is coloured and what the keys do. Without it, it is Markdown. */
  path?: string | undefined
  placeholder?: string
  ref?: Ref<CodeField>
  handle?: Ref<CodeEditorHandle>
  /** Where it opens. Only read then. */
  place?: LinePlace | undefined
  onPlace?: ((place: LinePlace) => void) | undefined
  onChange: (value: string) => void
  /** ⌘S, or Ctrl+S. */
  onSave: () => void
}

/** What is drawn in one go, in px: so it is not done with every step of a scroll. */
const PART = 400

/**
 * Text to write as in a code editor: numbered lines in their colours, and over them a field with the same text, unseen
 * but for its caret. So typing, input methods, undo and the keyboard of a phone are the system's own. As high as its
 * text: what it is in scrolls, which is a `code-scroll`. Of the lines only those near the view are in the page.
 */
export function CodeEditor(props: CodeEditorProps) {
  const { label, value, path = NOTES, placeholder, ref, handle, place, onPlace, onChange, onSave } = props
  const lines = useMemo(() => value.split("\n"), [value])
  const colours = useColours(path, value, lines)
  const own = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(ref, () => own.current!)
  const drawn = useRef<HTMLDivElement>(null)
  const { places, starts, by, ready } = useLinePlaces(lines, drawn)
  useImperativeHandle(handle, () => ({ topOf: (line) => places[Math.min(line, places.length - 1) - 1] ?? 0 }), [places])

  const [part, setPart] = useState({ from: 0, to: 2 * PART })
  /** Where the lines begin in what scrolls. */
  const inView = () => {
    const view = drawn.current?.closest('[data-slot="code-scroll"]')
    if (!view || !drawn.current || view.clientHeight === 0) return undefined
    const from = view.getBoundingClientRect().top - drawn.current.getBoundingClientRect().top
    return { view, from, to: from + view.clientHeight }
  }
  /** What was in view when it was scrolled last, and where the lines were then. */
  const noted = useRef<{ by: typeof by; places: Float64Array; from: number; height: number }>(undefined)
  const look = useEffectEvent((isScroll: boolean) => {
    const seen = inView()
    if (!seen) return
    const from = (Math.floor(seen.from / PART) - 1) * PART
    const to = (Math.ceil(seen.to / PART) + 1) * PART
    setPart((before) => (before.from === from && before.to === to ? before : { from, to }))
    if (!isScroll || !ready) return
    noted.current = { by, places, from: seen.from, height: seen.view.clientHeight }
    const first = lineAt(places, Math.max(0, seen.from))
    onPlace?.({ line: first + 1, top: places[first]! - seen.from })
  })
  /** The first line in view before the text came from outside, and how far below the start of the view it was, in px. */
  const held = useRef<{ line: number; top: number }>(undefined)
  const hold = useEffectEvent(() => {
    const at = held.current
    const seen = inView()
    if (!at || !seen || !ready) return
    held.current = undefined
    seen.view.scrollTop += places[at.line]! - at.top - seen.from
    look(false)
    noted.current = { by: by!, places, from: inView()!.from, height: seen.view.clientHeight }
  })
  useEffect(() => {
    const view = drawn.current?.closest('[data-slot="code-scroll"]')
    if (!view) return
    const onScroll = () => look(true)
    view.addEventListener("scroll", onScroll, { passive: true })
    // Also when it is shown again: a text that came while it was hidden has its place held still.
    const observer = new ResizeObserver(() => {
      hold()
      look(false)
    })
    observer.observe(view)
    return () => {
      view.removeEventListener("scroll", onScroll)
      observer.disconnect()
    }
  }, [])
  const isOpen = useRef(false)
  const open = useEffectEvent(() => {
    const seen = inView()
    if (!seen) return
    isOpen.current = true
    if (place) seen.view.scrollTop += (places[Math.min(place.line, lines.length) - 1] ?? 0) - place.top - seen.from
    look(false)
    noted.current = { by, places, from: inView()!.from, height: seen.view.clientHeight }
  })
  useLayoutEffect(() => {
    if (ready && !isOpen.current) open()
  }, [ready])

  const [caret, setCaret] = useState<number>()
  const now = useMemo(() => {
    if (caret === undefined) return undefined
    const line = lineAt(starts, caret)
    return { line, from: starts[line]! }
  }, [starts, caret])

  /** What the field had last, and what was selected in it. */
  const last = useRef({ value, from: 0, to: 0 })
  // Not a `value` of React: that writes the whole text into the page once more with every key.
  const [initial] = useState(value)
  useLayoutEffect(() => {
    const field = own.current!
    const { value: before, from, to } = last.current
    if (before === value) return
    // It is another text from outside. What is read stays where it is, also with lines more or fewer above it.
    const seen = noted.current
    if (seen) {
      const first = lineAt(seen.places, Math.max(0, seen.from))
      held.current = { line: movedLine(before.split("\n"), lines, first), top: seen.places[first]! - seen.from }
    }
    // And the caret would be at its end.
    field.value = value
    field.setSelectionRange(moved(from, before, value), moved(to, before, value))
    last.current = { value, from: field.selectionStart, to: field.selectionEnd }
  }, [value, lines])
  // After the text is in the field, and again once all its lines have their heights.
  useLayoutEffect(() => hold(), [value, ready, places])

  /** In another width the lines break elsewhere: the line with the caret stays in view, or else the first one there. */
  const stay = useEffectEvent(() => {
    const before = noted.current
    if (!before) return
    if (before.by === by) return void (before.places = places)
    const seen = inView()
    if (!seen || !by) return
    const isIn = (line: number) => {
      const top = before.places[line]! - before.from
      return top >= 0 && top < before.height
    }
    const written = lineAt(starts, last.current.from)
    const line = isIn(written) ? written : lineAt(before.places, Math.max(0, before.from))
    const most = Math.max(0, seen.view.clientHeight - by.height)
    // Of a line that begins over the view, something is still to be seen.
    const least = by.height - (places[line + 1]! - places[line]!)
    const top = Math.max(least, Math.min(most, before.places[line]! - before.from))
    seen.view.scrollTop += places[line]! - top - seen.from
    look(false)
    noted.current = { by, places, from: inView()!.from, height: seen.view.clientHeight }
  })
  useLayoutEffect(() => {
    if (ready) stay()
  }, [ready, by, places])
  const onLine = useEffectEvent((event: InputEvent) => {
    if (event.inputType !== "insertLineBreak" || !event.cancelable) return
    const { value, selectionStart: from, selectionEnd: to } = own.current!
    const change =
      (isMarkdown(path) && onReturn(value, from, to)) || onReturnInCode(value, from, to, path, stepOf(value, path))
    if (!change) return
    event.preventDefault()
    apply(own.current!, change)
  })
  useEffect(() => {
    const field = own.current!
    // Not the key: many a keyboard on a screen does not say which it was, and Return also takes a word from an input
    // method.
    const listener = (event: InputEvent) => onLine(event)
    field.addEventListener("beforeinput", listener)
    return () => field.removeEventListener("beforeinput", listener)
  }, [])
  const onSelection = useEffectEvent(() => {
    const field = own.current!
    if (document.activeElement !== field) return
    const { selectionStart: from, selectionEnd: to } = field
    last.current = { ...last.current, from, to }
    setCaret(from)
  })
  // Not React's `onSelect`: in a hydrated page it does not tell of a caret that was dragged, or moved on the space bar.
  useEffect(() => {
    const listener = () => onSelection()
    document.addEventListener("selectionchange", listener)
    return () => document.removeEventListener("selectionchange", listener)
  }, [])
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const { key, currentTarget: field, shiftKey, altKey } = event
    const { isComposing } = event.nativeEvent
    if (altKey) return
    if (event.metaKey || event.ctrlKey) {
      if (key.toLowerCase() !== "s" || shiftKey) return
      // Also in the middle of a word it is not the browser's, which would save the page.
      if (!isComposing) onSave()
    } else if (isComposing) return
    else if (key === "Tab")
      apply(field, onTab(value, field.selectionStart, field.selectionEnd, shiftKey, stepOf(value, path)))
    else return
    event.preventDefault()
  }

  const first = lineAt(places, part.from)
  const end = Math.min(lines.length, lineAt(places, part.to) + 1)
  return (
    <div data-slot="code-editor" data-safe-box="" data-keyboard-field="" data-prose={isMarkdown(path) ? "" : undefined}>
      <div ref={drawn} aria-hidden style={{ height: places.at(-1), paddingTop: places[first] }}>
        {lines.slice(first, end).map((line, i) => (
          <WrittenLine
            key={first + i}
            no={first + i + 1}
            text={line}
            isNow={first + i === now?.line}
            coloured={colours?.coloured}
            from={colours?.from(first + i)}
            split={colours?.splitOff(first + i)}
          />
        ))}
      </div>
      <Textarea
        ref={own}
        data-slot="code-field"
        aria-label={label}
        // For @veynode/keyboard: else it lays out all of the text with every key to know where the caret is.
        data-caret-after={now && ready ? `${now.from} ${places[now.line]}` : undefined}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        // A phone would make other words of names and commands, also in Markdown.
        autoCorrect="off"
        autoCapitalize={isMarkdown(path) ? undefined : "none"}
        defaultValue={initial}
        onChange={(event) => {
          const { value, selectionStart: from, selectionEnd: to } = event.target
          last.current = { value, from, to }
          held.current = undefined
          // Safari does not tell of a selection that an undo or an input method has moved.
          setCaret(from)
          onChange(value)
        }}
        onFocus={({ currentTarget }) => setCaret(currentTarget.selectionStart)}
        onBlur={() => setCaret(undefined)}
        onKeyDown={onKeyDown}
      />
    </div>
  )
}
