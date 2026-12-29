import { useMemo } from "react"

import { readCsv } from "./csv"
import { SheetTable } from "./SheetTable"

export default function CsvTable({ keptAs, path, text }: { keptAs: string; path: string; text: string }) {
  const sheet = useMemo(() => readCsv(text, /\.tsv$/i.test(path) ? "\t" : undefined), [path, text])
  return <SheetTable keptAs={keptAs} sheet={sheet} />
}
