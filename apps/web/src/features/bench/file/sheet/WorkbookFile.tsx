import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query"
import { fileSticker, Tabs, TabsList, TabsTrigger } from "@veynode/ui"
import { type ReactNode, useState } from "react"

import { readFrom, type Source } from "../../../../data/media"
import { Empty } from "../../../../shell/Page"
import { SheetTable } from "./SheetTable"
import { openWorkbook } from "./xlsx"

/** They are large, and quickly read again. */
const kept = { staleTime: Number.POSITIVE_INFINITY, gcTime: 60_000, structuralSharing: false, retry: false }

const workbookQuery = (source: Source) =>
  queryOptions({
    queryKey: ["workbook", source.key, source.version],
    queryFn: async ({ signal }) => openWorkbook(await readFrom(source, 0, source.bytes, signal)),
    ...kept,
  })

/** Which sheet of each file was looked at last, for as long as this page is there. */
const left = new Map<string, string>()

type WorkbookFileProps = {
  source: Source
  /** What is there until it is known. */
  waits: ReactNode
  /** What is there when it cannot be read. */
  instead: (why: string) => ReactNode
}

/** A spreadsheet to look at: its sheets, one at a time. */
export default function WorkbookFile({ source, waits, instead }: WorkbookFileProps) {
  // While the agent writes it anew, what was there stays until the new one is here.
  const book = useQuery({ ...workbookQuery(source), placeholderData: keepPreviousData })
  const [chosen, setChosen] = useState(() => left.get(source.key))
  const sheets = book.data?.sheets ?? []
  const shown = sheets.find(({ name }) => name === chosen) ?? sheets[0]
  const sheet = useQuery({
    queryKey: ["sheet", source.key, book.isPlaceholderData ? "before" : source.version, shown?.name],
    queryFn: () => shown!.read(),
    enabled: shown !== undefined && !book.isPlaceholderData,
    placeholderData: (before, query) => (query?.queryKey[3] === shown?.name ? before : undefined),
    ...kept,
  })
  const choose = (name: string) => {
    left.set(source.key, name)
    setChosen(name)
  }
  const error = book.error ?? sheet.error
  if (error && !sheet.data) return instead(error.message)
  if (!shown) return waits
  return (
    <>
      {sheets.length > 1 && (
        <Tabs value={shown.name} onValueChange={choose} className="flex-none overflow-x-auto px-4 pb-2">
          <TabsList>
            {sheets.map(({ name }) => (
              <TabsTrigger key={name} value={name} className="px-3">
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}
      {!sheet.data ? (
        waits
      ) : sheet.data.rows.length === 0 ? (
        <Empty title="This sheet is empty" sticker={fileSticker("a.xlsx")} />
      ) : (
        <SheetTable key={shown.name} keptAs={`${source.key} ${shown.name}`} sheet={sheet.data} />
      )}
    </>
  )
}
