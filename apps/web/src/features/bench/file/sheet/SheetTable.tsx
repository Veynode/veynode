import { useIsMobile } from "@veynode/ui"
import { memo, useCallback, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react"

import { columnName, coveredRows, CUT_NOTE, type Merge, type Sheet, widthsOf } from "./sheet"

import "./sheet.css"

/** In px, as a finger or a mouse needs them. */
const SIZES = {
  phone: { row: 36, letter: 9.5, numbers: 44 },
  wide: { row: 28, letter: 8.2, numbers: 48 },
}
/** Room beside the text of a cell. */
const BESIDE = 17
/** So much more than is seen is drawn, for a quick scroll. */
const AHEAD = 300

type Position = { row: number; column: number }

type Place = {
  /** Down, in rows, and to the right, in columns: they are of another size on a phone. */
  down: number
  right: number
  pressed: Position | undefined
}
/** Where each table was left, for as long as this page is there. */
const left = new Map<string, Place>()

type Part = { top: number; bottom: number; left: number; right: number }

/** What is seen of the sheet, in steps: a scroll of a few px draws nothing. */
function usePart() {
  const areaRef = useRef<HTMLDivElement>(null)
  const [part, setPart] = useState<Part>({ top: 0, bottom: 1200, left: 0, right: 1600 })
  const read = () => {
    const { scrollTop, scrollLeft, clientHeight, clientWidth } = areaRef.current!
    const step = (px: number) => Math.floor(px / 100) * 100
    const next = {
      top: step(scrollTop) - AHEAD,
      bottom: step(scrollTop + clientHeight) + 100 + AHEAD,
      left: step(scrollLeft) - AHEAD,
      right: step(scrollLeft + clientWidth) + 100 + AHEAD,
    }
    setPart((now) =>
      now.top === next.top && now.bottom === next.bottom && now.left === next.left && now.right === next.right
        ? now
        : next,
    )
  }
  useLayoutEffect(() => {
    const sizes = new ResizeObserver(read)
    sizes.observe(areaRef.current!)
    return () => sizes.disconnect()
  }, [])
  return { areaRef, part, read }
}

/** A table to look through: only what is near the view is in the page. Its columns line up and its headings stay. */
export function SheetTable({ keptAs, sheet }: { keptAs: string; sheet: Sheet }) {
  const { rows, columns, merges, frozen, cut } = sheet
  const { row: height, letter, numbers } = useIsMobile() ? SIZES.phone : SIZES.wide
  const { areaRef, part, read } = usePart()
  const [pressed, setPressed] = useState(() => left.get(keptAs)?.pressed)
  /** Where each column begins, and where the last one ends. */
  const starts = useMemo(() => {
    const all = [0]
    for (const width of widthsOf(sheet)) all.push(all.at(-1)! + Math.round(width * letter) + BESIDE)
    return all
  }, [sheet, letter])
  const size = useRef("")
  /** Where that brought it: in a higher view not as far as it was left. */
  const returned = useRef<{ top: number; left: number }>(undefined)
  const goBack = useEffectEvent(() => {
    const before = left.get(keptAs)
    if (!before) return
    const column = Math.min(Math.floor(before.right), columns - 1)
    const from = starts[column] ?? 0
    const to = starts[column + 1] ?? from
    areaRef.current!.scrollTop = before.down * height
    areaRef.current!.scrollLeft = from + (before.right - column) * (to - from)
    size.current = `${areaRef.current!.clientWidth} ${areaRef.current!.clientHeight}`
    returned.current = { top: areaRef.current!.scrollTop, left: areaRef.current!.scrollLeft }
  })
  // Before it is seen.
  useLayoutEffect(() => goBack(), [])
  const noteScroll = () => {
    const { scrollTop, scrollLeft, clientHeight, clientWidth } = areaRef.current!
    // Hidden, it is at its start.
    if (clientHeight === 0) return
    // In a larger view the browser moved it, as there is less to scroll.
    const now = `${clientWidth} ${clientHeight}`
    const isMoved = size.current !== "" && size.current !== now
    size.current = now
    if (isMoved || (returned.current?.top === scrollTop && returned.current.left === scrollLeft)) return
    returned.current = undefined
    const column = Math.max(
      starts.findLastIndex((start) => start <= scrollLeft),
      0,
    )
    const from = starts[column] ?? 0
    const to = starts[column + 1] ?? from
    left.set(keptAs, {
      pressed: left.get(keptAs)?.pressed ?? pressed,
      down: scrollTop / height,
      right: column + (to > from ? (scrollLeft - from) / (to - from) : 0),
    })
  }
  const press = useCallback(
    (cell: Position) => {
      setPressed(cell)
      left.set(keptAs, { ...(left.get(keptAs) ?? { down: 0, right: 0 }), pressed: cell })
    },
    [keptAs],
  )
  const covered = useMemo(() => coveredRows(merges, columns), [merges, columns])
  const { left: min, right: max } = part
  const seen = useMemo(() => {
    const result: number[] = []
    for (let column = 0; column < columns && starts[column]! < max; column++)
      if (starts[column + 1]! > min) result.push(column)
    return result
  }, [columns, starts, min, max])
  const grid = useMemo(() => ({ rows, starts, height, numbers, press }), [rows, starts, height, numbers, press])
  const first = Math.max(Math.floor(part.top / height), frozen)
  const last = Math.min(Math.ceil(part.bottom / height), rows.length)
  const drawn = Array.from({ length: Math.max(last - first, 0) }, (_, at) => first + at)

  const drawRow = (row: number) => (
    <SheetRow
      key={row}
      row={row}
      grid={grid}
      seen={seen}
      covered={covered[row]}
      pressed={pressed?.row === row ? pressed.column : undefined}
    />
  )
  /** Those that begin above the view reach into it. */
  const mergesIn = (from: number, to: number, isHead: boolean) =>
    merges
      .filter(
        ({ row, rows, column, columns }) =>
          row < frozen === isHead &&
          row < to &&
          row + rows > from &&
          starts[column + columns]! > min &&
          starts[column]! < max,
      )
      .map((merge) =>
        drawCell(grid, merge.row, merge.column, pressed?.row === merge.row ? pressed.column : undefined, merge),
      )
  /** Beside the rows, whose numbers a screen reader has from them. */
  const numbersOf = (those: number[]) => (
    <div aria-hidden data-slot="sheet-numbers">
      {those.map((row) => (
        <div key={row} data-slot="sheet-number" style={{ top: height * (row + 1), height, width: numbers }}>
          {row >= 0 && row + 1}
        </div>
      ))}
    </div>
  )

  const cell = pressed && rows[pressed.row]?.[pressed.column]
  return (
    <div data-slot="sheet" className="flex min-h-0 flex-1 flex-col">
      {cut && <p className="flex-none bg-muted px-4 py-2 text-sm text-muted-foreground">{CUT_NOTE}</p>}
      <div data-slot="sheet-pressed" aria-live="polite">
        <b>{pressed ? columnName(pressed.column) + (pressed.row + 1) : ""}</b>
        <span data-hint={!pressed || undefined}>
          {pressed ? cell?.text : "Press a cell to read all of it"}
          {cell?.formula && cell.formula !== cell.text && <i>{cell.formula}</i>}
          {cell?.formula && cell.formula === cell.text && <i>The file has no result for this formula</i>}
        </span>
      </div>
      <div
        ref={areaRef}
        role="grid"
        aria-rowcount={rows.length}
        data-slot="sheet-area"
        data-safe-box=""
        tabIndex={0}
        onScroll={() => {
          read()
          noteScroll()
        }}
      >
        <div data-slot="sheet-all" style={{ width: numbers + starts.at(-1)!, height: height * (rows.length + 1) }}>
          <div data-slot="sheet-head" style={{ height: height * (frozen + 1) }}>
            {numbersOf(Array.from({ length: frozen + 1 }, (_, at) => at - 1))}
            <div role="row" data-slot="sheet-row">
              {seen.map((column) => (
                <div
                  key={column}
                  role="columnheader"
                  data-slot="sheet-letter"
                  style={{ left: numbers + starts[column]!, width: starts[column + 1]! - starts[column]!, height }}
                >
                  {columnName(column)}
                </div>
              ))}
            </div>
            {Array.from({ length: frozen }, (_, row) => drawRow(row))}
            {mergesIn(0, frozen, true)}
          </div>
          <div data-slot="sheet-body">
            {numbersOf(drawn)}
            {drawn.map(drawRow)}
            {mergesIn(first, last, false)}
          </div>
        </div>
      </div>
    </div>
  )
}

type Grid = {
  rows: Sheet["rows"]
  starts: number[]
  height: number
  numbers: number
  press: (cell: Position) => void
}

type RowProps = {
  grid: Grid
  row: number
  seen: number[]
  covered: Uint8Array | undefined
  pressed: number | undefined
}

const SheetRow = memo(function SheetRow({ grid, row, seen, covered, pressed }: RowProps) {
  return (
    <div role="row" aria-rowindex={row + 1} data-slot="sheet-row">
      {seen.map((column) => !covered?.[column] && drawCell(grid, row, column, pressed))}
    </div>
  )
})

function drawCell(
  { rows, starts, height, numbers, press }: Grid,
  row: number,
  column: number,
  pressed: number | undefined,
  merge?: Merge,
) {
  const cell = rows[row]?.[column]
  const isPressed = pressed === column
  return (
    <div
      key={`${row}:${column}`}
      role="gridcell"
      aria-colindex={column + 1}
      aria-selected={isPressed}
      data-slot="sheet-cell"
      data-number={cell?.isNumber}
      data-merged={merge && ""}
      style={{
        top: height * (row + 1),
        left: numbers + starts[column]!,
        width: starts[column + (merge?.columns ?? 1)]! - starts[column]!,
        height: height * (merge?.rows ?? 1),
      }}
      onClick={() => press({ row, column })}
    >
      <span>{cell?.text}</span>
    </div>
  )
}
