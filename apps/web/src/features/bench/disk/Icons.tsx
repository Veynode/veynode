import type { DiskEntry } from "@veynode/protocol"
import { heightSample, type VirtualListHandle } from "@veynode/virtual-list"
import {
  type ReactNode,
  type Ref,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import type { Place } from "../../../data/nodes"
import { MARKS } from "../files/FileRow"
import type { Mark } from "../files/tree"
import { KeptList } from "../left"
import { type Hands, Item, type ViewHandle } from "./Item"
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
  mark?: Mark | undefined
  isChosen: boolean
  isHidden?: boolean
  onPick?: () => void
  children: ReactNode
}

const Cell = ({ name, title, mark, isChosen, isHidden = false, onPick, children }: CellProps) => (
  <div data-part="cell" data-chosen={isChosen ? "" : undefined} data-hidden={isHidden ? "" : undefined}>
    <div data-part="picture">{children}</div>
    <span data-part="title" className={mark && MARKS[mark].look}>
      {title}
    </span>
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
  /** Asked for before there were rows. */
  const asked = useRef<string>(undefined)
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
  const {
    marks,
    ignored,
    selected,
    naming,
    folder: { path },
  } = hands
  const rows = useMemo(
    () =>
      across === 0
        ? []
        : Array.from({ length: Math.ceil(entries.length / across) }, (_, i) => {
            const cells = entries.slice(i * across, (i + 1) * across)
            return { id: cells[0]!.name, cells }
          }),
    [entries, across],
  )
  // Choosing another icon or resizing the grid leaves Git status alone.
  const marked = useMemo(
    () =>
      rows.map((row) => {
        const paths = row.cells.map(({ name }) => childOf(path, name))
        return {
          ...row,
          marks: paths.map((one) => marks.get(one) ?? "").join(),
          ignored: paths.map((one) => (ignored.has(one) ? "1" : "0")).join(""),
        }
      }),
    [rows, path, marks, ignored],
  )
  const scrollTo = (name: string) => {
    if (across === 0) return void (asked.current = name)
    const row = rows.find(({ cells }) => cells.some((one) => one.name === name))
    if (row) list.current?.scrollTo(row.id)
  }
  useImperativeHandle(ref, () => ({ across, scrollTo }))
  const showAsked = useEffectEvent(() => {
    const name = asked.current
    if (across === 0 || name === undefined) return
    asked.current = undefined
    scrollTo(name)
  })
  useEffect(() => showAsked(), [across])
  const items = useMemo(
    () =>
      marked.map((row) => ({
        ...row,
        room,
        chosen: row.cells.map(({ name }) => (selected.has(name) ? "1" : "0")).join(""),
        ...(naming && row.cells.some(({ name }) => name === naming.name) && { naming }),
      })),
    [marked, room, selected, naming],
  )
  return (
    <div ref={box} data-part="list" role="listbox" aria-label="Files" aria-multiselectable>
      {/* It opens with its rows, or it could not open at one of them. */}
      {across > 0 && (
        <KeptList
          // With another number in a row they are other rows.
          key={across}
          ref={list}
          keptAs={hands.keptAs}
          // In another width, or as a list, a row began with another one.
          rowOf={(name) => rows.find(({ cells }) => cells.some((one) => one.name === name))?.id}
          items={items}
          samples={samples}
          height={(_row, _width, by) => by.row}
        >
          {({ cells, room, chosen, marks, ignored, naming }) => (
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
                    mark={(marks.split(",")[i] || undefined) as Mark | undefined}
                    isHidden={entry.hidden === true || ignored[i] === "1"}
                    onPick={() => hands.onChoose(entry.name, "too")}
                  >
                    <Thumb place={place} path={childOf(hands.folder.path, entry.name)} entry={entry} size={72} />
                  </Cell>
                </Item>
              ))}
            </div>
          )}
        </KeptList>
      )}
    </div>
  )
}
