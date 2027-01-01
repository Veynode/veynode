import { type CSSProperties, memo, type MouseEvent, type Ref, useMemo, useRef, useState, type ReactNode } from "react"
import { ChevronsUpDownIcon } from "lucide-react"

import { Stretch, stretchesOf } from "../lib/stretch"
import { Checkbox } from "../primitives/checkbox"
import { type HighlightedSides, tokensOf } from "./highlight"
import { fileDiff, type DiffLine, type FileDiffModel, firstLines } from "./line-diff"
import { LineText } from "./LineText"

/**
 * Changed lines that are chosen together, from one place in the model's lines to before another. `off`: the places of
 * those that are not, while the others are.
 */
export type DiffPick = { from: number; to: number; on: boolean; off: readonly number[] }

/** Two versions of a text of which neither is the newer one: what the old and the new one are called. */
type Versus = readonly [string, string]

type Picks = {
  /** Has a box beside the first line of each, or what stands `over` it. In their order. */
  picks?: readonly DiffPick[] | undefined
  /** `at`: which of the picks. `line`: the place of the one line it is about. */
  onPick?: ((at: number, on: boolean, line?: number) => void) | undefined
}

/** What is to be said of a line, by its place in the model's lines. It stands before the line, in place of the old number. */
type Note = ((place: number) => ReactNode) | undefined

/** What stands under a line, such as a comment: under it also when the line is elsewhere. */
export type DiffUnder = { place: number; key: string; is: ReactNode }

export type DiffViewProps = Picks & {
  /** Something is to be said of a line: its sign is a button for that, and for a finger all of it. The same function. */
  onComment?: ((place: number) => void) | undefined
  /** In the order of their places. A fold with one of them in it is open. */
  under?: readonly DiffUnder[] | undefined
  /** What stands over each of the picks instead of a box, to choose with. */
  over?: ((at: number) => ReactNode) | undefined
  versus?: Versus | undefined
  /** The same function for the same text. */
  note?: Note
  /** The text before; null or empty for a new file. */
  oldText?: string | null | undefined
  /** The text after; null for a deleted file. */
  newText?: string | null | undefined
  /** A model already computed (by FileDiff, which also shows its counts). */
  model?: FileDiffModel | undefined
  /** Both sides coloured (useHighlightedSides); plain until they arrive. */
  sides?: HighlightedSides | undefined
  /** The unchanged stretches that are shown, by their place. Without it, it keeps them by itself. */
  unfolded?: ReadonlySet<number> | undefined
  onUnfoldedChange?: ((unfolded: ReadonlySet<number>) => void) | undefined
  /** Long lines wrap. Without it they scroll sideways, all together. */
  wraps?: boolean | undefined
  /** Whether a long one shows all of its lines, or the first ones over a button. Without it, it has no button. */
  whole?: boolean | undefined
  onWholeChange?: ((whole: boolean) => void) | undefined
  /** What it is drawn in, to look for its selected lines (`selectedLines`). */
  ref?: Ref<HTMLDivElement> | undefined
}

function Text({ line, sides }: { line: DiffLine; sides?: HighlightedSides | undefined }): ReactNode {
  const tokens = !sides
    ? undefined
    : line.kind === "del"
      ? tokensOf(sides.old, (line.oldNo ?? 0) - 1)
      : tokensOf(sides.new, (line.newNo ?? 0) - 1)
  return line.text ? <LineText text={line.text} tokens={tokens} mark={line.mark} /> : " "
}

type RowProps = {
  line: DiffLine
  sides?: HighlightedSides | undefined
  /** It is among lines that are not chosen. */
  off: boolean
  /** Others of its change are. */
  some: boolean
  /** The box that stands before it, or its room. Undefined where nothing is chosen. */
  box?: ReactNode
  /** Chooses it by itself, or leaves it. */
  onPick?: ((on: boolean) => void) | undefined
  onComment?: (() => void) | undefined
  note: ReactNode
  versus: Versus | undefined
}

function Row(props: RowProps) {
  const { line, sides, off, some, box, onPick, onComment, note, versus: [old, now] = ["Removed", "Added"] } = props
  const sign = line.kind === "add" ? "+" : line.kind === "del" ? "−" : ""
  return (
    <div data-slot="diff-line" data-kind={line.kind} data-off={off || undefined} data-some={some || undefined}>
      {box !== undefined && <span data-slot="diff-pick">{box}</span>}
      {onPick && (
        <button
          type="button"
          data-slot="diff-pick-line"
          data-pick-line=""
          // The box before the change is there for the keyboard: one stop for each line would be too many.
          tabIndex={-1}
          aria-pressed={!off}
          aria-label={`${line.kind === "add" ? now : old} line ${line.newNo ?? line.oldNo}`}
          title={off ? "Take this line too" : "Leave this line out"}
          onClick={() => onPick(off)}
        />
      )}
      {note === undefined ? (
        <span data-slot="diff-no">{line.oldNo ?? ""}</span>
      ) : (
        <span data-slot="diff-note">{note}</span>
      )}
      <span data-slot="diff-no">{line.newNo ?? ""}</span>
      {onComment ? (
        <button
          type="button"
          data-slot="diff-sign"
          tabIndex={-1}
          aria-label={`Comment on line ${line.newNo ?? line.oldNo}`}
          title="Comment on this line"
          onClick={onComment}
        >
          {sign}
        </button>
      ) : (
        <span data-slot="diff-sign" aria-hidden>
          {sign}
        </span>
      )}
      <span data-slot="diff-text">
        <span className="sr-only">{line.kind === "context" ? "" : `${line.kind === "add" ? now : old}: `}</span>
        <Text line={line} sides={sides} />
      </span>
    </div>
  )
}

type LinesProps = Picks & {
  lines: DiffLine[]
  from: number
  to: number
  sides?: HighlightedSides | undefined
  note: Note
  versus: Versus | undefined
  onComment: ((place: number) => void) | undefined
}

/** A distant stretch can come into view without any of the preceding ones. */
function pickAt(picks: readonly DiffPick[], place: number): number {
  let lo = 0
  let hi = picks.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (picks[mid]!.to <= place) lo = mid + 1
    else hi = mid
  }
  return lo
}

const Lines = memo(function Lines(props: LinesProps) {
  const { lines, from, to, sides, picks, onPick, note, versus, onComment } = props
  const own = lines.slice(from, to)
  const kind = own[0]?.kind
  const row = (line: DiffLine, i: number) => {
    const place = from + i
    const at = line.kind === "context" || !picks ? -1 : pickAt(picks, place)
    const pick = picks?.[at]
    const box = onPick && pick && pick.from === place && (
      <Checkbox
        checked={pick.on && pick.off.length === 0}
        indeterminate={pick.off.length > 0}
        onCheckedChange={(on) => onPick(at, on)}
        aria-label={`Change ${at + 1}`}
      />
    )
    return (
      <Row
        key={i}
        line={line}
        sides={sides}
        off={pick !== undefined && (!pick.on || pick.off.includes(place))}
        some={pick !== undefined && pick.off.length > 0}
        box={onPick && picks && (box || null)}
        onPick={onPick && pick && pick.to - pick.from > 1 ? (on) => onPick(at, on, place) : undefined}
        onComment={onComment && (() => onComment(place))}
        note={note?.(place)}
        versus={versus}
      />
    )
  }
  return (
    <Stretch
      text={own.map(({ text }) => text)}
      first={from === 0}
      from={from}
      far={own.every((line) => line.kind === kind) ? kind : undefined}
    >
      {() => own.map(row)}
    </Stretch>
  )
})

function Fold({ count, onOpen }: { count: number; onOpen: () => void }) {
  return (
    <button type="button" data-slot="diff-fold" onClick={onOpen}>
      <ChevronsUpDownIcon className="size-3.5" />
      Show {count} unchanged {count === 1 ? "line" : "lines"}
    </button>
  )
}

/** The place of the line whose words were pressed. */
function placeOf(target: EventTarget): number | undefined {
  const line = (target as Element).closest('[data-slot="diff-text"]')?.parentElement
  const stretch = line?.parentElement
  return line && stretch ? Number(stretch.dataset.from) + [...stretch.children].indexOf(line) : undefined
}

/** A finger has no room for the sign: a tap on the words does the same, but not one that lets go of a selection. */
function useTap(onComment: ((place: number) => void) | undefined) {
  const selects = useRef(false)
  if (!onComment) return undefined
  return {
    onPointerDown: () => {
      selects.current = getSelection()?.isCollapsed === false
    },
    onClick: ({ target }: MouseEvent) => {
      if (selects.current || !matchMedia("(pointer: coarse)").matches || getSelection()?.isCollapsed === false) return
      const place = placeOf(target)
      if (place !== undefined) onComment(place)
    },
  }
}

/**
 * A file's changes, line by line: two columns of line numbers, a sign, the line; the characters
 * that changed inside a replaced line marked, in the file's syntax colours when they have loaded. Unchanged stretches are folded; each fold opens on
 * its own. Long lines scroll sideways, so the columns stay in line, unless it `wraps`. With `picks` each change can be
 * chosen or left, by its box or line by line at its numbers, or with what is `over` it, and what is left is pale.
 */
export function DiffView(props: DiffViewProps) {
  const { oldText, newText, model, sides, unfolded, onUnfoldedChange, picks, onPick, over, versus, note, ref } = props
  const { wraps, whole, onWholeChange, onComment, under = [] } = props
  const diff = useMemo(() => model ?? fileDiff(oldText, newText), [model, oldText, newText])
  const [own, setOwn] = useState<ReadonlySet<number>>(() => new Set())
  const open = unfolded ?? own
  const tap = useTap(onComment)
  const openFold = (i: number) => {
    const next = new Set(open).add(i)
    setOwn(next)
    onUnfoldedChange?.(next)
  }

  const parts: ReactNode[] = []
  // The ranges, picks and comments are all in file order. Consume each once,
  // including when a long conflict has thousands of separate choices.
  let nextPick = 0
  let nextUnder = 0
  const holds = (to: number) => nextUnder < under.length && under[nextUnder]!.place < to
  const show = (from: number, to: number) => {
    if (over && picks) {
      while (nextPick < picks.length && picks[nextPick]!.from < to) {
        const at = nextPick++
        const pick = picks[at]!
        if (pick.from < from) continue
        showLines(from, pick.from)
        parts.push(
          <div key={`over${at}`} data-slot="diff-over">
            {over(at)}
          </div>,
        )
        showLines(pick.from, pick.to)
        from = pick.to
      }
    }
    showLines(from, to)
  }
  const showLines = (from: number, to: number) => {
    let start = from
    while (holds(to)) {
      const { place, key, is } = under[nextUnder++]!
      if (place < from) continue
      // Several may be under one line.
      if (place >= start) showStretches(start, place + 1)
      start = place + 1
      parts.push(
        <div key={`under-${key}`} data-slot="diff-under">
          {is}
        </div>,
      )
    }
    showStretches(start, to)
  }
  const showStretches = (from: number, to: number) => {
    for (const [start, end] of stretchesOf(from, to))
      parts.push(
        <Lines
          key={start}
          lines={diff.lines}
          from={start}
          to={end}
          sides={sides}
          picks={picks}
          onPick={onPick}
          note={note}
          versus={versus}
          onComment={onComment}
        />,
      )
  }
  const last = diff.hunks.length
  const first = whole === undefined ? undefined : firstLines(diff)
  const until = whole || first === undefined ? diff.lines.length : first
  let end = 0
  for (let i = 0; i < last; i++) {
    const hunk = diff.hunks[i]!
    if (hunk.start >= until) break
    if (hunk.hiddenBefore) {
      if (open.has(i) || holds(hunk.start)) show(end, hunk.start)
      else parts.push(<Fold key={`fold${i}`} count={hunk.hiddenBefore} onOpen={() => openFold(i)} />)
    }
    end = Math.min(hunk.start + hunk.lines.length, until)
    show(hunk.start, end)
  }
  if (diff.hiddenAfter && until === diff.lines.length) {
    if (open.has(last) || holds(diff.lines.length)) show(end, diff.lines.length)
    else parts.push(<Fold key="fold-end" count={diff.hiddenAfter} onOpen={() => openFold(last)} />)
  }

  /** All that are there once it is whole: without those in a fold that is closed. */
  const count =
    first === undefined || whole
      ? 0
      : diff.hunks.reduce(
          (sum, { lines, hiddenBefore }, i) => sum + lines.length + (open.has(i) ? hiddenBefore : 0),
          open.has(last) ? diff.hiddenAfter : 0,
        )
  const final = diff.lines.at(-1)
  const digits = String(Math.max(final?.oldNo ?? 0, final?.newNo ?? 0)).length
  return (
    <div ref={ref} data-slot="diff" role="table" aria-label="Changes">
      <div
        data-slot="diff-scroll"
        data-picks={picks && onPick && ""}
        data-versus={versus && ""}
        data-notes={note && ""}
        data-wraps={wraps && ""}
        data-comments={onComment && ""}
        data-first={first !== undefined && !whole ? "" : undefined}
        style={{ "--digits": digits } as CSSProperties}
        {...tap}
      >
        {parts}
      </div>
      {first !== undefined && (
        <button type="button" data-slot="diff-more" aria-expanded={whole} onClick={() => onWholeChange?.(!whole)}>
          {whole ? "Show less" : count === 1 ? "Show the whole line" : `Show all ${count} lines`}
        </button>
      )}
    </div>
  )
}
