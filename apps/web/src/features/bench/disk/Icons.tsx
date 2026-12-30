import type { DiskEntry } from "@veynode/protocol"
import { heightSample, VirtualList, type VirtualListHandle, type VirtualListPosition } from "@veynode/virtual-list"
import { type ReactNode, type Ref, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react"

import type { Place } from "../../../data/nodes"
import { type Hands, Item, type ViewHandle } from "./Item"
import { noteAt, wasAt } from "./left"
import { NameInTwo } from "./Name"
import { NameField } from "./NameField"
import { Thumb } from "./Preview"
import { Pick } from "./Rows"
import { childOf } from "./where"

/** So wide is one at least, in px. */
const LEAST = 124
/** So much of that is not for the name: the gap, and what is around it. */
const AROUND = 26

type CellProps = {
  name: string
  title: ReactNode
  isChosen: boolean
  isHidden?: boolean
  onPick?: () => void
  children: ReactNode
}

const Cell = ({ name, title, isChosen, isHidden = false, onPick, children }: CellProps) => (
  <div data-part="cell" data-chosen={isChosen ? "" : undefined} data-hidden={isHidden ? "" : undefined}>
    <div data-part="picture">{children}</div>
    <span data-part="title">{title}</span>
    <Pick name={name} isChosen={isChosen} {...(onPick && { onPick })} />
  </div>
)

const samples = {
  row: heightSample(
    <div data-part="cells">
      <Cell name="Sample" title={<span>Sample</span>} isChosen={false}>
        {null}
      </Cell>
    </div>,
  ),
}

type IconRow = { id: string; cells: DiskEntry[] }

/** Where rows with so many in each open: at the one that has what was the first in view. Read once, as they open. */
function OpensAt({
  hands,
  rows,
  children,
}: {
  hands: Hands
  rows: IconRow[]
  children: (at: VirtualListPosition | undefined) => ReactNode
}) {
  const [at] = useState(() => {
    const last = wasAt(hands, "icons")
    const first = last && rows.find(({ cells }) => cells.some(({ name }) => name === last.key))
    return first && { key: first.id, top: last.top }
  })
  return children(at)
}

/** The folder as icons, as many in a row as there is room for. */
export function DiskIcons({
  ref,
  place,
  entries,
  hands,
}: {
  ref: Ref<ViewHandle>
  place: Place
  entries: DiskEntry[]
  hands: Hands
}) {
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<VirtualListHandle>(null)
  const [wide, setWide] = useState(0)
  const across = wide === 0 ? 0 : Math.max(1, Math.floor(wide / LEAST))
  const room = wide / across - AROUND
  useLayoutEffect(() => {
    const look = () => setWide(box.current!.clientWidth)
    look()
    const watch = new ResizeObserver(look)
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])
  const rows = useMemo(
    () =>
      across === 0
        ? []
        : Array.from({ length: Math.ceil(entries.length / across) }, (_, i): IconRow => {
            const cells = entries.slice(i * across, (i + 1) * across)
            return { id: cells[0]!.name, cells }
          }),
    [entries, across],
  )
  useImperativeHandle(
    ref,
    () => ({
      across,
      scrollTo: (name) => {
        const row = rows.find(({ cells }) => cells.some((one) => one.name === name))
        if (row) list.current?.scrollTo(row.id)
        else if (across === 0) wanted.current = name
      },
    }),
    [across, rows],
  )
  /** Asked for before it was known how many are in a row. */
  const wanted = useRef<string>(undefined)
  useLayoutEffect(() => {
    const name = wanted.current
    if (across === 0 || name === undefined) return
    wanted.current = undefined
    const row = rows.find(({ cells }) => cells.some((one) => one.name === name))
    if (row) list.current?.scrollTo(row.id)
  }, [across, rows])
  const names = new Set(hands.chosen.names)
  return (
    <div ref={box} data-part="list" role="listbox" aria-label="Files" aria-multiselectable>
      {across > 0 && (
        // With another number in a row they are other rows.
        <OpensAt key={across} hands={hands} rows={rows}>
          {(at) => (
            <VirtualList
              ref={list}
              items={rows.map((row) => ({
                ...row,
                room,
                chosen: row.cells.map(({ name }) => (names.has(name) ? "1" : "0")).join(""),
                ...(row.cells.some(({ name }) => name === hands.naming?.name) && { naming: hands.naming }),
              }))}
              samples={samples}
              height={(_row, _width, by) => by.row}
              defaultPosition={at}
              onPositionChange={(at) => noteAt(hands, "icons", at)}
            >
              {({ cells, room, chosen, naming }) => (
                <div data-part="cells" style={{ gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))` }}>
                  {cells.map((entry, i) => (
                    <Item key={entry.name} entry={entry} hands={hands} isOption>
                      <Cell
                        name={entry.name}
                        title={
                          naming?.name !== entry.name ? (
                            <NameInTwo name={entry.name} room={room} />
                          ) : naming.to === undefined ? (
                            <NameField name={entry.name} written={hands.written} onName={hands.onName} />
                          ) : (
                            <NameInTwo name={naming.to} room={room} />
                          )
                        }
                        isChosen={chosen[i] === "1"}
                        isHidden={entry.hidden === true}
                        onPick={() => hands.onChoose(entry.name, "too")}
                      >
                        <Thumb place={place} path={childOf(hands.folder.path, entry.name)} entry={entry} size={72} />
                      </Cell>
                    </Item>
                  ))}
                </div>
              )}
            </VirtualList>
          )}
        </OpensAt>
      )}
    </div>
  )
}
