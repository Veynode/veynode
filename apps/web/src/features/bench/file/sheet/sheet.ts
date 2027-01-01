/** `isNumber`: it stands at the end of its cell, as numbers do. `formula`: what it is worked out from. */
export type Cell = { text: string; isNumber?: boolean; formula?: string }

/** From 0, as the rows and the columns are. */
export type Merge = { row: number; column: number; rows: number; columns: number }

/** One sheet as it is shown. A row or a cell with nothing in it may be left out. */
export type Sheet = {
  rows: readonly (readonly (Cell | undefined)[] | undefined)[]
  columns: number
  /** In letters. Undefined: as wide as what is in it. */
  widths: readonly (number | undefined)[]
  merges: readonly Merge[]
  /** So many rows stay at the top. */
  frozen: number
  /** There is more in the file. */
  cut: boolean
}

/** A phone has all of them in memory. */
export const MOST_ROWS = 10_000
export const MOST_COLUMNS = 200
/** More than these would leave no room for the rest on a phone. */
export const MOST_FROZEN = 4

/** What a sheet says that is not shown whole. */
export const CUT_NOTE = `Only the first ${MOST_ROWS.toLocaleString("en")} rows and ${MOST_COLUMNS} columns are shown`

/** 0 is A, 26 is AA. */
export function columnName(column: number): string {
  let name = ""
  for (let rest = column + 1; rest > 0; rest = Math.floor((rest - 1) / 26))
    name = String.fromCharCode(65 + ((rest - 1) % 26)) + name
  return name
}

/** How many letters wide a text is: Chinese and the like count twice. */
function lettersOf(text: string): number {
  if (!/[\u2E80-\uFFFF]/.test(text)) return text.length
  let count = 0
  for (const letter of text) count += letter > "\u2E7F" ? 2 : 1
  return count
}

const NARROWEST = 5
/** The rest is read by pressing the cell. */
const WIDEST = 36
/** So many rows say how wide a column is for its texts. */
const LOOKED_AT = 200

/** How wide each column is, in letters. One that the file makes too narrow for its numbers is wider: half a number is another. */
export function widthsOf({ rows, columns, widths, merges }: Sheet): number[] {
  const across = new Set<number>()
  for (const merge of merges) if (merge.columns > 1) across.add(merge.row * columns + merge.column)
  const sizes = Array.from({ length: columns }, (_, column) => {
    const given = widths[column]
    return given === undefined ? NARROWEST : Math.min(Math.max(given, 2), WIDEST * 2)
  })
  // Walk populated rows once, including numbers beyond the sample.
  for (let row = 0; row < rows.length; row++) {
    const cells = rows[row]
    if (!cells) continue
    const end = Math.min(columns, cells.length)
    for (let column = 0; column < end; column++) {
      const cell = cells[column]
      if (!cell || (!cell.isNumber && (row >= LOOKED_AT || widths[column] !== undefined))) continue
      const most = sizes[column]!
      if (most >= WIDEST || cell.text.length * 2 <= most || across.has(row * columns + column)) continue
      sizes[column] = Math.max(most, Math.min(lettersOf(cell.text.slice(0, WIDEST)), WIDEST))
    }
  }
  return sizes
}

/** A byte per cell only in rows with merges, instead of a string key for every covered cell. */
export function coveredRows(merges: readonly Merge[], columns: number): Uint8Array[] {
  const covered: Uint8Array[] = []
  for (const merge of merges) {
    for (let row = merge.row; row < merge.row + merge.rows; row++) {
      const cells = (covered[row] ??= new Uint8Array(columns))
      cells.fill(1, merge.column, merge.column + merge.columns)
    }
  }
  return covered
}
