import type { WTermOptions } from "@wterm/dom"

type Core = Pick<Exclude<WTermOptions["core"], undefined>, "getCell" | "getCols" | "getRows" | "getCursor">
type WithHistory = Core &
  Pick<Exclude<WTermOptions["core"], undefined>, "getScrollbackCount" | "getScrollbackCell" | "getScrollbackLineLen">

/** How many rows from the first one on a program has written in, or has its cursor in: those below are blank. */
export function usedRows(core: Core): number {
  const cursor = core.getCursor().row
  let last = core.getRows() - 1
  while (last > cursor && isBlank(core, last)) last--
  return last + 1
}

/** The rows around this one up to those without text. Undefined: they are more than `most`. Row 0 is the oldest. */
export function rowsAround(core: WithHistory, row: number, most: number): { start: number; end: number } | undefined {
  const before = core.getScrollbackCount()
  const hasText = (at: number) => {
    const offset = before - at - 1
    const cols = offset < 0 ? core.getCols() : core.getScrollbackLineLen(offset)
    for (let col = 0; col < cols; col++)
      if ((offset < 0 ? core.getCell(at - before, col) : core.getScrollbackCell(offset, col)).char > 32) return true
    return false
  }
  let [start, end] = [row, row]
  while (start > 0 && end - start < most && hasText(start - 1)) start--
  while (end < before + core.getRows() - 1 && end - start < most && hasText(end + 1)) end++
  return end - start < most ? { start, end } : undefined
}

function isBlank(core: Core, row: number): boolean {
  for (let col = 0; col < core.getCols(); col++) {
    const { char, bg, bgRgb, flags } = core.getCell(row, col)
    // Only the colour of a bar, too, is something to see.
    if (char > 32 || flags !== 0 || bgRgb !== undefined || bg !== DEFAULT_COLOR) return false
  }
  return true
}

/** As wterm's cores say that a cell has no colour of its own. */
const DEFAULT_COLOR = 256
