import { dayAndTimeOf, fileSticker, Sticker } from "@veynode/ui"
import { heightSample, VirtualList, type VirtualListHandle } from "@veynode/virtual-list"
import { useAtom } from "jotai"
import { CheckIcon, ChevronDownIcon, ChevronRightIcon, ChevronUpIcon } from "lucide-react"
import { type CSSProperties, type ReactNode, type Ref, useImperativeHandle, useRef } from "react"

import { type Hands, idOf, Item, type ViewHandle } from "./Item"
import { Name } from "./Name"
import { NameField } from "./NameField"
import { orderAtom } from "./shown"
import { kindOf, nameOf, orderBy, type Row as Entry, type Sort, weightOf } from "./where"

/** For a finger. A mouse chooses with the item itself. */
export function Pick({ name, isChosen, onPick }: { name: string; isChosen: boolean; onPick?: () => void }) {
  return (
    <button
      type="button"
      data-pick=""
      tabIndex={-1}
      aria-label={`Choose ${name}`}
      aria-pressed={isChosen}
      onClick={(e) => {
        e.stopPropagation()
        onPick?.()
      }}
    >
      <i>{isChosen && <CheckIcon />}</i>
    </button>
  )
}

type RowProps = {
  entry: Entry
  isChosen: boolean
  /** The one before it is chosen too, and the one after it: then they are one. */
  isAfter?: boolean
  isBefore?: boolean
  /** Every other one has a ground of its own. */
  isOdd?: boolean
  /** In a column there is only room for the name. */
  isBare?: boolean
  /** What it is called, while that is not what the list says: or a field for it. */
  title?: ReactNode
  onPick?: () => void
  /** `isDeep`: with all folders in it. */
  onUnfold?: ((isDeep: boolean) => void) | undefined
}

/** So much further in is what a folder has in it, in px. */
const INSIDE = 18

/** What of a file is to be seen. Its presses are the list's. */
function Row({ entry, isChosen, isAfter, isBefore, isOdd = false, isBare = false, title, onPick, onUnfold }: RowProps) {
  const { name, folder, bytes, changed, hidden, depth = 0, isOpen = false } = entry
  return (
    <div
      data-part="row"
      data-chosen={isChosen ? "" : undefined}
      data-after={isAfter ? "" : undefined}
      data-before={isBefore ? "" : undefined}
      data-hidden={hidden ? "" : undefined}
      data-bare={isBare ? "" : undefined}
      data-odd={isOdd ? "" : undefined}
      style={depth > 0 ? ({ "--in": `${depth * INSIDE}px` } as CSSProperties) : undefined}
    >
      {onUnfold && (
        <button
          type="button"
          data-part="twist"
          tabIndex={-1}
          aria-label={`${isOpen ? "Close" : "Open"} ${nameOf(name)} here`}
          aria-expanded={isOpen}
          disabled={!folder}
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            onUnfold(e.altKey)
          }}
        >
          <ChevronRightIcon />
        </button>
      )}
      <Sticker kind={folder ? "folder" : fileSticker(name)} size={20} flat={false} />
      <span data-part="name">{title ?? <Name name={name} />}</span>
      {isBare ? (
        folder && <ChevronRightIcon data-part="into" aria-hidden />
      ) : (
        <>
          <span data-part="size">{folder ? "" : weightOf(bytes)}</span>
          <span data-part="when">{changed ? dayAndTimeOf(changed) : ""}</span>
          <span data-part="kind">{kindOf(entry)}</span>
        </>
      )}
      <Pick name={name} isChosen={isChosen} {...(onPick && { onPick })} />
    </div>
  )
}

/** All rows are as high as this one. */
const SAMPLE = { name: "Sample", bytes: 1, changed: 1 }
const samples = {
  row: heightSample(<Row entry={SAMPLE} isChosen={false} />),
  bare: heightSample(<Row entry={SAMPLE} isChosen={false} isBare />),
}

export function DiskRows({
  ref,
  entries,
  hands,
  isBare = false,
}: {
  ref?: Ref<ViewHandle>
  entries: Entry[]
  hands: Hands
  isBare?: boolean
}) {
  const list = useRef<VirtualListHandle>(null)
  useImperativeHandle(ref, () => ({ scrollTo: (name) => list.current?.scrollTo(name) }), [])
  const names = new Set(hands.chosen.names)
  return (
    <div data-part="list">
      <VirtualList
        ref={list}
        items={entries.map((entry, i) => ({
          ...entry,
          id: entry.name,
          isChosen: names.has(entry.name),
          ...(names.has(entry.name) && {
            isAfter: i > 0 && names.has(entries[i - 1]!.name),
            isBefore: i + 1 < entries.length && names.has(entries[i + 1]!.name),
          }),
          isOdd: !isBare && i % 2 === 1,
          ...(hands.naming?.name === entry.name && { isNaming: true, to: hands.naming.to }),
        }))}
        samples={samples}
        height={(_row, _width, by) => (isBare ? by.bare : by.row)}
        choice={{
          listId: `${hands.label} list`,
          label: "Files",
          chosen: hands.chosen.last,
          optionId: (name) => idOf(hands, name),
        }}
      >
        {({ isChosen, isAfter = false, isBefore = false, isOdd, isNaming, to, id: name, ...entry }) => (
          <Item entry={entry} hands={hands}>
            <Row
              entry={entry}
              isChosen={isChosen}
              isAfter={isAfter}
              isBefore={isBefore}
              isOdd={isOdd}
              isBare={isBare}
              title={
                isNaming ? (
                  to !== undefined ? (
                    <Name name={to} />
                  ) : (
                    <NameField name={name} onName={hands.onName} />
                  )
                ) : undefined
              }
              onPick={() => hands.onChoose(name, "too")}
              onUnfold={hands.onUnfold && ((isDeep) => hands.onUnfold?.(name, isDeep))}
            />
          </Item>
        )}
      </VirtualList>
    </div>
  )
}

export const SORT_NAMES: Record<Sort, string> = { name: "Name", changed: "Date modified", size: "Size", kind: "Kind" }
const PARTS: [Sort, part: string][] = [
  ["name", "name"],
  ["changed", "when"],
  ["size", "size"],
  ["kind", "kind"],
]

/** More than any window has room for. */
const MOST_EMPTY = 80
/** Every other row has its ground under the last file too, as far down as there is room. */
export const EmptyRows = ({ after }: { after: number }) => (
  <div data-part="empty" aria-hidden>
    {Array.from({ length: MOST_EMPTY }, (_, i) => (
      <div key={i} data-part="row" data-odd={(after + i) % 2 === 1 ? "" : undefined} />
    ))}
  </div>
)

/** Over the list: what each column is, and a press puts it in that order. */
export function RowsHead() {
  const [order, setOrder] = useAtom(orderAtom)
  return (
    <div data-part="columns-head">
      {PARTS.map(([by, part]) => (
        <button
          key={by}
          type="button"
          data-part={part}
          aria-pressed={order.by === by}
          aria-label={`Sort by ${SORT_NAMES[by].toLowerCase()}`}
          onClick={() => setOrder(orderBy(order, by))}
        >
          {SORT_NAMES[by]}
          {order.by === by && (order.down ? <ChevronDownIcon aria-hidden /> : <ChevronUpIcon aria-hidden />)}
        </button>
      ))}
    </div>
  )
}
