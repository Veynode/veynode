import { type EditorState, type Extension, RangeSetBuilder, StateEffect } from "@codemirror/state"
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view"

import { colourer } from "./carried-colours"
import type { ThemeSource } from "./code-theme"
import type { Coloured, Token } from "./coloured"
import { colouredBefore, colourLater } from "./highlight-queue"

/** All of a text is coloured again, so not with every key. */
const REST_MS = 200
/** So far a blank line looks for others to know how far in it is. */
const FAR = 50

const FONT_ITALIC = 1
const FONT_BOLD = 2

const setTheme = StateEffect.define<ThemeSource | undefined>()
/** What has the code in the colours of another theme from now on. */
export const inTheme = (theme: ThemeSource | undefined) => setTheme.of(theme)
const arrived = StateEffect.define<null>()

const marks = new Map<string, Decoration>()
function markOf({ color = "", fontStyle = 0 }: Token): Decoration | undefined {
  if (!color && !fontStyle) return undefined
  const key = `${color} ${fontStyle}`
  let mark = marks.get(key)
  if (!mark) {
    const italic = fontStyle & FONT_ITALIC ? ";font-style:italic" : ""
    const bold = fontStyle & FONT_BOLD ? ";font-weight:600" : ""
    marks.set(key, (mark = Decoration.mark({ attributes: { style: `color:${color}${italic}${bold}` } })))
  }
  return mark
}

const widthOf = (text: string, tab: number) => {
  let width = 0
  for (const letter of text) {
    if (letter === " ") width++
    else if (letter === "\t") width += tab - (width % tab)
    else return width
  }
  // Nothing but space.
  return undefined
}

/** How far in a line is, in letters. A blank one is as far in as those around it both are. */
function indentOf({ doc, tabSize }: EditorState, no: number): number {
  const own = widthOf(doc.line(no).text, tabSize)
  if (own !== undefined) return own
  const look = (by: 1 | -1) => {
    for (let at = no + by; at >= 1 && at <= doc.lines && Math.abs(at - no) <= FAR; at += by) {
      const width = widthOf(doc.line(at).text, tabSize)
      if (width !== undefined) return width
    }
    return 0
  }
  return Math.min(look(-1), look(1))
}

const current = Decoration.line({ attributes: { "data-now": "" } })

/** Selection heads are ordered. Several cursors can share the same line. */
function currentLines({ doc, selection }: EditorState): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  let last = -1
  for (const { head } of selection.ranges) {
    const { from } = doc.lineAt(head)
    if (from !== last) builder.add(from, from, current)
    last = from
  }
  return builder.finish()
}

/** The lines near the view, each with its number, how far in it is, and its colours. */
export function deskColours(extension: string, isColoured: boolean, theme: ThemeSource | undefined): Extension {
  class Colours {
    decorations: DecorationSet
    current: DecorationSet
    readonly #view: EditorView
    #theme = theme
    #last: { coloured: Coloured; lines: string[] } | undefined
    #of: ReturnType<typeof colourer> | undefined
    #visible = new Map<number, Token[]>()
    #timer: ReturnType<typeof setTimeout> | undefined
    #isGone = false

    constructor(view: EditorView) {
      this.#view = view
      const text = view.state.doc.toString()
      const known = colouredBefore(extension, text, theme)
      if (known) this.#have(known, view.state.doc)
      else this.#ask(0)
      this.decorations = this.#draw(view)
      this.current = currentLines(view.state)
    }

    update({ view, state, docChanged, viewportChanged, selectionSet, transactions }: ViewUpdate): void {
      const effects = transactions.flatMap((one) => one.effects)
      const themed = effects.find((one) => one.is(setTheme))
      if (themed) {
        this.#theme = themed.value as ThemeSource | undefined
        this.#ask(0)
      }
      if (docChanged) {
        this.#ask(REST_MS)
        this.#carry(state)
      }
      if (docChanged || selectionSet) this.current = currentLines(state)
      if (docChanged || viewportChanged || effects.some((one) => one.is(arrived))) this.decorations = this.#draw(view)
    }

    destroy(): void {
      this.#isGone = true
      clearTimeout(this.#timer)
    }

    #have(coloured: Coloured, asked: EditorState["doc"]): void {
      this.#visible.clear()
      this.#last = { coloured, lines: asked.toJSON() }
      this.#carry(this.#view.state, asked)
    }

    /** Until the text is coloured again its lines keep the colours they had. */
    #carry({ doc }: EditorState, asked?: EditorState["doc"]): void {
      const last = this.#last
      this.#of = last && colourer(last.coloured, last.lines, doc === asked ? last.lines : doc.toJSON())
    }

    #ask(ms: number): void {
      if (!isColoured) return
      clearTimeout(this.#timer)
      this.#timer = setTimeout(async () => {
        const asked = this.#theme
        const doc = this.#view.state.doc
        const coloured = await colourLater(extension, doc.toString(), false, asked)
        if (!coloured || this.#isGone || asked !== this.#theme) return
        this.#have(coloured, doc)
        this.#view.dispatch({ effects: arrived.of(null) })
      }, ms)
    }

    #draw({ state, visibleRanges }: EditorView): DecorationSet {
      const builder = new RangeSetBuilder<Decoration>()
      const visible = { previous: this.#visible, drawn: new Map<number, Token[]>() }
      let drawn = 0
      for (const { from, to } of visibleRanges)
        for (let at = from; at <= to;) {
          const line = state.doc.lineAt(at)
          at = line.to + 1
          // Two ranges may be of one long line.
          if (line.number <= drawn) continue
          drawn = line.number
          const no = String(line.number)
          const attributes = {
            "data-slot": "code-text",
            "data-no": no,
            "data-row": no,
            style: `--indent:${indentOf(state, line.number)}`,
          }
          builder.add(line.from, line.from, Decoration.line({ attributes }))
          let start = line.from
          for (const token of this.#of?.(line.number - 1, visible) ?? []) {
            const end = Math.min(start + token.content.length, line.to)
            const mark = end > start && markOf(token)
            if (mark) builder.add(start, end, mark)
            start = end
          }
        }
      this.#visible = visible.drawn
      return builder.finish()
    }
  }
  return ViewPlugin.fromClass(Colours, {
    decorations: (one) => one.decorations,
    provide: (plugin) => EditorView.decorations.of((view) => view.plugin(plugin)?.current ?? Decoration.none),
  })
}
