import { useQuery } from "@tanstack/react-query"
import { heightSample, VirtualList, type VirtualListPosition } from "@veynode/virtual-list"
import { type ReactNode, useMemo, useState } from "react"

import type { Source } from "../../../../data/media"
import { Empty } from "../../../../shell/Page"
import { weightOf } from "../../disk/where"
import { FileRow } from "../../files/FileRow"
import { openAtFirst, rowsOf, treeOf } from "./tree"
import { listZip } from "./zip-list"

const Size = ({ bytes }: { bytes: number }) => (
  <span className="flex-none text-xs text-muted-foreground tabular-nums">{weightOf(bytes)}</span>
)
const samples = {
  row: heightSample(
    <FileRow path="" name="Sample" depth={0}>
      <Size bytes={1} />
    </FileRow>,
  ),
}

/** What was open in each, and where it was left, for as long as this page is there. */
const left = new Map<string, { open?: ReadonlySet<string>; at?: VirtualListPosition | undefined }>()

type ZipFileProps = {
  source: Source
  /** What is there until it is known. */
  waits: ReactNode
  /** What is there when it cannot be read. */
  instead: (why: string) => ReactNode
}

/** What is in a zip, without unpacking it: its folders open and close. */
export default function ZipFile({ source, waits, instead }: ZipFileProps) {
  const { data, error } = useQuery({
    queryKey: ["zip", source.key, source.version],
    queryFn: ({ signal }) => listZip(source, signal),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 60_000,
    retry: false,
  })
  const files = useMemo(() => data?.filter(({ path }) => !path.endsWith("/")) ?? [], [data])
  const root = useMemo(() => treeOf(data ?? []), [data])
  const [own, setOpen] = useState(() => left.get(source.key)?.open)
  const open = useMemo(() => own ?? openAtFirst(root, files.length), [own, root, files])
  const rows = useMemo(() => rowsOf(root, open), [root, open])
  if (error) return instead(error.message)
  if (!data) return waits
  if (rows.length === 0) return <Empty title="There is nothing in this zip" />
  const toggle = (path: string) => {
    const now = new Set(open)
    if (!now.delete(path)) now.add(path)
    setOpen(now)
    left.set(source.key, { ...left.get(source.key), open: now })
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="flex-none border-b px-4 pb-2 text-sm text-muted-foreground tabular-nums">
        {files.length.toLocaleString("en")} {files.length === 1 ? "file" : "files"}, {weightOf(root.bytes)} unpacked
      </p>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-1 pb-[calc(var(--stack-inset-bottom,0px)+16px)]">
        <VirtualList
          items={rows}
          samples={samples}
          height={(_row, _width, by) => by.row}
          defaultPosition={left.get(source.key)?.at}
          onPositionChange={(at) => left.set(source.key, { ...left.get(source.key), at })}
        >
          {({ id, name, depth, folder, open: isOpen, bytes }) => (
            <FileRow
              path={id}
              name={name}
              depth={depth}
              folder={folder}
              open={isOpen}
              {...(folder && { onClick: () => toggle(id) })}
            >
              <Size bytes={bytes} />
            </FileRow>
          )}
        </VirtualList>
      </div>
    </div>
  )
}
