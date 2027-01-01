import { brokenAddress, isSame, joined, type Row, type Span, tidied, widerSpan, wordSpan } from "./spans"

/** What a finger has to rest, and how far it may stray meanwhile, as for iOS's own. */
const HOLD_MS = 500
const STRAY_PX = 10
/** The name shell.css has a look for. */
const HIGHLIGHT = "held-text"

/** As the finger leaves, iOS selects its own word once more, a moment later. */
const LEFT_MS = 300
/** A finger this near to the edge scrolls, by up to so many px in a frame. */
const EDGE_PX = 32
const SCROLL_PX = 12

/** So much of the row is seen over the finger, on each side of the end it drags, and so far from it. */
const LOUPE_CHARS = 9
const LOUPE_PX = 58

/** A row that is drawn, and where. */
export type DrawnRow = Row & { element: Element }

/**
 * Text selected with a finger. While the keyboard is up iOS selects nothing outside of the field that is typed in,
 * however long the finger rests. Here it does: the word under it, and all it is dragged over from there. The field keeps
 * the focus, and with it the keyboard. iOS does not draw such a selection, so it is highlighted, and has ends to drag.
 * Without the keyboard iOS selects by itself, but only a piece of an address: it gets the same word.
 */
export class HeldText {
  readonly #element: HTMLElement
  readonly #field: HTMLTextAreaElement
  readonly #rows: () => DrawnRow[]
  readonly #cols: () => number
  readonly #listening = new AbortController()
  #held = false
  #timer = 0
  #finger: { x: number; y: number; strayed: boolean } | undefined
  /** What stays selected while a finger drags: the word it came down on, or the other end. */
  #word: Range | undefined
  #scrolling = 0
  /** A finger came down without the keyboard, and iOS may select there. `before`: what was selected then. */
  #touched: { before: Range | undefined; until: number } | undefined
  readonly #loupe = document.createElement("div")
  readonly #before = document.createTextNode("")
  readonly #after = document.createTextNode("")
  readonly #ends = { start: this.#end("start"), end: this.#end("end") }

  constructor(element: HTMLElement, field: HTMLTextAreaElement, rows: () => DrawnRow[], cols: () => number) {
    this.#element = element
    this.#field = field
    this.#rows = rows
    this.#cols = cols
    if (!CSS.supports("-webkit-touch-callout", "none") || !CSS.highlights) return
    this.#loupe.dataset.slot = "held-loupe"
    this.#loupe.ariaHidden = "true"
    for (const text of [this.#before, this.#after]) {
      const span = document.createElement("span")
      span.append(text)
      this.#loupe.append(span)
    }
    const { signal } = this.#listening
    const move = (event: TouchEvent) => this.#move(event)
    element.addEventListener("touchstart", (event) => this.#start(event), { passive: true, signal })
    element.addEventListener("touchend", (event) => this.#letGoOf(event), { signal })
    element.addEventListener("touchcancel", () => this.#letGo(), { signal })
    // What is typed goes to where the selection is, so it has to be in the field again. ⌘C on a keyboard needs it here.
    element.addEventListener("keydown", ({ metaKey }) => metaKey || this.release(), { capture: true, signal })
    document.addEventListener(
      "selectionchange",
      () => {
        this.#pick()
        this.#update()
      },
      { signal },
    )
    // Scrolling waits for a listener that may refuse it, so there is one only while it is needed.
    field.addEventListener("focus", () => element.addEventListener("touchmove", move, { passive: false }), { signal })
    field.addEventListener(
      "blur",
      () => {
        element.removeEventListener("touchmove", move)
        this.#letGo()
        this.#update()
      },
      { signal },
    )
  }

  /** Nothing is selected any more, and what is typed goes to the field. */
  release(): void {
    if (!this.#held) return
    this.#field.setSelectionRange(this.#field.value.length, this.#field.value.length)
    this.#update()
  }

  /** An address broken by the program itself is one line. On touch, also tidy the copied text. */
  selectedText(text: string, tidy: boolean): string {
    const range = selected(this.#element)
    if (!range) return text
    const rows = this.#rows()
    const span = spanOf(rows, range)
    if (!span) return text
    const broken = brokenAddress(rows, span.from.row, this.#cols())
    if (broken && isSame(broken, span)) return joined(rows, broken)
    return text && tidy ? tidied(text, rows[span.from.row]!.text.slice(0, span.from.at)) : text
  }

  /**
   * Selects more around it. "all": only all of it is more. A row: what is around that goes on in rows that are not drawn.
   * `total`: how many rows there are.
   */
  widen(total: number): "done" | "all" | number {
    const rows = this.#rows()
    const span = spanOf(rows, selected(this.#element))
    const wider = span && widerSpan(rows, span, total, this.#cols())
    if (wider === "cut") return rows[span!.from.row]!.row
    if (!wider) return "all"
    select(rangeOf(rows, wider))
    return "done"
  }

  end(): void {
    this.#letGo()
    this.#listening.abort()
    this.#hold(undefined)
  }

  #start({ touches, target }: TouchEvent): void {
    this.#letGo()
    const [touch] = touches
    // On the field itself iOS has its own menu.
    this.#touched = undefined
    if (!touch || touches.length > 1 || target === this.#field) return
    if (document.activeElement !== this.#field) {
      this.#touched = { before: selected(this.#element)?.cloneRange(), until: Infinity }
      return
    }
    this.#finger = { x: touch.clientX, y: touch.clientY, strayed: false }
    this.#timer = window.setTimeout(() => this.#select(touch.clientX, touch.clientY), HOLD_MS)
  }

  #move(event: TouchEvent): void {
    const [touch] = event.touches
    if (!touch || !this.#finger) return
    if (this.#word) {
      event.preventDefault()
      this.#dragTo(touch.clientX, touch.clientY)
    } else if (Math.hypot(touch.clientX - this.#finger.x, touch.clientY - this.#finger.y) > STRAY_PX) {
      this.#finger.strayed = true
      clearTimeout(this.#timer)
    }
  }

  #letGoOf(event: TouchEvent): void {
    const isTap = this.#finger && !this.#finger.strayed && !this.#word
    // The click after it would take the focus from the field.
    if (this.#word || (isTap && this.#held)) event.preventDefault()
    if (isTap) this.release()
    if (this.#touched) this.#touched.until = event.timeStamp + LEFT_MS
    this.#letGo()
  }

  #letGo(): void {
    clearTimeout(this.#timer)
    cancelAnimationFrame(this.#scrolling)
    this.#scrolling = 0
    this.#finger = undefined
    this.#word = undefined
    this.#loupe.remove()
  }

  #select(x: number, y: number): void {
    const point = this.#pointAt(x, y)
    this.#word = point && this.#wordOf(point.node, point.offset)
    if (this.#word) this.#extend(this.#word, x, y)
  }

  #wordOf(node: Node, offset: number): Range | undefined {
    const rows = this.#rows()
    const row = rows.findIndex(({ element }) => element.contains(node))
    const span =
      row < 0 ? undefined : wordSpan(rows, { row, at: offsetIn(rows[row]!.element, node, offset) }, this.#cols())
    return span && rangeOf(rows, span)
  }

  /** A piece of a word that iOS has selected by itself becomes the whole word. An end that is dragged stays where it is. */
  #pick(): void {
    const range = selected(this.#element)
    if (!this.#touched || !range) return
    const { before, until } = this.#touched
    if (performance.now() > until || (before && sharesEnd(range, before))) return
    const word = this.#wordOf(range.startContainer, range.startOffset)
    const isPiece =
      word && word.toString() !== range.toString() && word.comparePoint(range.endContainer, range.endOffset) === 0
    if (isPiece) select(word)
  }

  /** At an edge what is beyond it comes into view, and is selected too, for as long as the finger rests there. */
  #dragTo(x: number, y: number): void {
    cancelAnimationFrame(this.#scrolling)
    if (!this.#word) return
    const edges = this.#extend(this.#word, x, y)
    this.#look(edges)
    const { top, bottom } = (this.#element.parentElement ?? this.#element).getBoundingClientRect()
    const beyond = Math.min(0, y - top - EDGE_PX) + Math.max(0, y - bottom + EDGE_PX)
    if (beyond === 0) return
    const before = this.#element.scrollTop
    this.#element.scrollTop += Math.sign(beyond) * Math.ceil(Math.min(1, Math.abs(beyond) / EDGE_PX) * SCROLL_PX)
    if (this.#element.scrollTop !== before) this.#scrolling = requestAnimationFrame(() => this.#dragTo(x, y))
  }

  /** The finger covers what it is at. */
  #look(edges: Edges | undefined): void {
    const selection = document.getSelection()
    const range = selected(this.#element)
    const [node, offset] = [selection?.focusNode, selection?.focusOffset ?? 0]
    if (!range || !node) return
    const row = this.#rowOf(node)
    if (!row) return
    const at = offsetIn(row, node, offset)
    const isStart = node === range.startContainer && offset === range.startOffset
    const box = (edges ?? edgesOf(range))[isStart ? "start" : "end"]
    const text = row.textContent ?? ""
    const before = text.slice(Math.max(0, at - LOUPE_CHARS), at)
    const after = text.slice(at, at + LOUPE_CHARS)
    if (this.#before.data !== before) this.#before.data = before
    if (this.#after.data !== after) this.#after.data = after
    if (!this.#loupe.isConnected) this.#element.append(this.#loupe)
    const room = (this.#element.parentElement ?? this.#element).getBoundingClientRect()
    const own = this.#element.getBoundingClientRect()
    const half = this.#loupe.offsetWidth / 2
    const above = box.top - LOUPE_PX
    const x = Math.max(room.left + half + 4, Math.min(box.x, room.right - half - 4))
    const y = above > room.top + 4 ? above : box.top + box.height + LOUPE_PX
    this.#loupe.style.left = `${x - half - own.left + this.#element.scrollLeft}px`
    this.#loupe.style.top = `${y - own.top + this.#element.scrollTop}px`
  }

  /** From the word to the finger, whichever way that is. The word stays in it. */
  #extend(word: Range, x: number, y: number): Edges | undefined {
    const point = this.#pointAt(x, y)
    // What was printed meanwhile may have taken the word's line.
    if (!point || !word.startContainer.isConnected || !word.endContainer.isConnected) return
    const side = word.comparePoint(point.node, point.offset)
    const [from, to] = [
      [word.startContainer, word.startOffset],
      [word.endContainer, word.endOffset],
    ] as const
    const finger = [point.node, point.offset] as const
    // One end was dragged onto the other.
    if (word.collapsed && side === 0) return
    if (side < 0) document.getSelection()?.setBaseAndExtent(...to, ...finger)
    else document.getSelection()?.setBaseAndExtent(...from, ...(side > 0 ? finger : to))
    return this.#update()
  }

  #pointAt(x: number, y: number): { node: Node; offset: number } | undefined {
    // Over the edge it is what stands there.
    const { top, bottom } = (this.#element.parentElement ?? this.#element).getBoundingClientRect()
    const at = document.caretRangeFromPoint(x, Math.max(top + 1, Math.min(y, bottom - 1)))
    if (!at) return
    const { startContainer: node, startOffset: offset } = at
    return this.#rowOf(node) ? { node, offset } : undefined
  }

  #rowOf(node: Node): Element | undefined {
    const row = (node instanceof Element ? node : node.parentElement)?.closest(".term-row")
    return row && this.#element.contains(row) ? row : undefined
  }

  /** A knob at the start or the end, as iOS has them: dragged, it takes that end along. */
  #end(side: "start" | "end"): HTMLElement {
    const knob = document.createElement("div")
    knob.dataset.slot = "held-end"
    knob.dataset.side = side
    let off = { x: 0, y: 0 }
    const stop = (event: Event) => event.stopPropagation()
    // The terminal would take them for a tap in it. A finger that comes down on a knob stays with it.
    for (const kind of ["pointerdown", "mousedown", "click"]) knob.addEventListener(kind, stop)
    knob.addEventListener(
      "touchstart",
      (event) => {
        stop(event)
        const [touch] = event.touches
        const range = selected(this.#element)
        if (!touch || event.touches.length > 1 || !range) return
        const box = edgesOf(range)[side]
        off = { x: box.x - touch.clientX, y: box.top + box.height / 2 - touch.clientY }
        this.#word = range.cloneRange()
        this.#word.collapse(side === "end")
      },
      { passive: true },
    )
    knob.addEventListener(
      "touchmove",
      (event) => {
        stop(event)
        event.preventDefault()
        const [touch] = event.touches
        if (touch) this.#dragTo(touch.clientX + off.x, touch.clientY + off.y)
      },
      { passive: false },
    )
    knob.addEventListener("touchend", (event) => {
      stop(event)
      event.preventDefault()
      this.#letGo()
    })
    knob.addEventListener("touchcancel", () => this.#letGo())
    return knob
  }

  /** The terminal moves the selection with its text as it prints, and drops it once that is overwritten. */
  #update(): Edges | undefined {
    const range = document.activeElement === this.#field ? selected(this.#element) : undefined
    return this.#hold(range)
  }

  #hold(range: Range | undefined): Edges | undefined {
    if (!range) {
      if (this.#held) {
        CSS.highlights.delete(HIGHLIGHT)
        for (const knob of Object.values(this.#ends)) knob.remove()
        this.#held = false
      }
      return
    }
    this.#held = true
    CSS.highlights.set(HIGHLIGHT, new Highlight(range))
    const edges = edgesOf(range)
    const { left, top } = this.#element.getBoundingClientRect()
    const { scrollLeft, scrollTop } = this.#element
    for (const side of ["start", "end"] as const) {
      const knob = this.#ends[side]
      const box = edges[side]
      knob.style.left = `${box.x - left + scrollLeft}px`
      knob.style.top = `${box.top - top + scrollTop}px`
      knob.style.height = `${box.height}px`
      if (!knob.isConnected) this.#element.append(knob)
    }
    return edges
  }
}

const sharesEnd = (one: Range, other: Range) =>
  one.compareBoundaryPoints(Range.START_TO_START, other) === 0 ||
  one.compareBoundaryPoints(Range.END_TO_END, other) === 0

/** What is selected in it. */
function selected(element: Element): Range | undefined {
  const selection = document.getSelection()
  if (!selection?.rangeCount || selection.isCollapsed) return
  const range = selection.getRangeAt(0)
  return element.contains(range.commonAncestorContainer) ? range : undefined
}

function select(range: Range): void {
  const { startContainer, startOffset, endContainer, endOffset } = range
  document.getSelection()?.setBaseAndExtent(startContainer, startOffset, endContainer, endOffset)
}

type Edges = ReturnType<typeof edgesOf>

/** Measure once before moving either end. A long selection may have thousands of boxes. */
function edgesOf(range: Range) {
  const boxes = range.getClientRects()
  let i = 0
  let j = boxes.length - 1
  while (i <= j && !boxes[i]!.width) i++
  while (j > i && !boxes[j]!.width) j--
  const first = boxes[i] ?? range.getBoundingClientRect()
  const last = i <= j ? boxes[j]! : first
  return {
    start: { x: first.left, top: first.top, height: first.height },
    end: { x: last.right, top: last.top, height: last.height },
  }
}

function rangeOf(rows: DrawnRow[], { from, to }: Span): Range {
  const range = document.createRange()
  range.setStart(...textPoint(rows[from.row]!.element, from.at, false))
  range.setEnd(...textPoint(rows[to.row]!.element, to.at, true))
  return range
}

/** The rows it is in. An end of it may lie between two of them. */
function spanOf(rows: DrawnRow[], range: Range | undefined): Span | undefined {
  if (!range) return
  const { startContainer, startOffset, endContainer, endOffset } = range
  const first = rows.findIndex(({ element }) => range.intersectsNode(element))
  const last = rows.findLastIndex(({ element }) => range.intersectsNode(element))
  if (first < 0) return
  const [start, end] = [rows[first]!, rows[last]!]
  return {
    from: {
      row: first,
      at: start.element.contains(startContainer) ? offsetIn(start.element, startContainer, startOffset) : 0,
    },
    to: {
      row: last,
      at: end.element.contains(endContainer) ? offsetIn(end.element, endContainer, endOffset) : end.text.length,
    },
  }
}

function offsetIn(row: Element, node: Node, offset: number): number {
  const before = document.createRange()
  before.selectNodeContents(row)
  before.setEnd(node, offset)
  return before.toString().length
}

/** Where in the text nodes of a row the character is. Between two of them: at the end of the first, or not. */
function textPoint(row: Element, offset: number, isEnd: boolean): [Node, number] {
  const texts = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
  let left = offset
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const { length } = node.textContent ?? ""
    if (left < length || (isEnd && left === length)) return [node, left]
    left -= length
  }
  return [row, row.childNodes.length]
}
