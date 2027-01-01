import { dayAndTimeOf, fileSticker, Sticker } from "@veynode/ui"
import { heightSample, type VirtualListHandle } from "@veynode/virtual-list"
import { CheckIcon, ChevronDownIcon, ChevronRightIcon, ChevronUpIcon } from "lucide-react"
import { type CSSProperties, type ReactNode, type Ref, useImperativeHandle, useMemo, useRef } from "react"

import { MARKS, MarkSign } from "../files/FileRow"
import type { Mark } from "../files/tree"
import { KeptList } from "../left"
import { type Hands, idOf, Item, type ViewHandle } from "./Item"
import { Name } from "./Name"
import { NameField } from "./NameField"
import { useLayout } from "./shown"
import { childOf, kindOf, nameOf, orderBy, type Row as Entry, type Sort, SORT_NAMES, weightOf } from "./where"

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
  mark?: Mark | undefined
  isIgnored?: boolean
  isChosen: boolean
  /** The one before it is chosen too, and the one after it: then they are one. */
  isAfter?: boolean
  isBefore?: boolean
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
function Row({
  entry,
  mark,
  isIgnored,
  isChosen,
  isAfter,
  isBefore,
  isBare = false,
  title,
  onPick,
  onUnfold,
}: RowProps) {
  const { name, folder, bytes, changed, hidden, depth = 0, isOpen = false } = entry
  return (
    <div
      data-part="row"
      data-chosen={isChosen ? "" : undefined}
      data-after={isAfter ? "" : undefined}
      data-before={isBefore ? "" : undefined}
      data-hidden={hidden || isIgnored ? "" : undefined}
      data-bare={isBare ? "" : undefined}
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
      <Sticker kind={folder ? "folder" : fileSticker(name)} size={22} flat={false} />
      <span data-part="name" className={mark && MARKS[mark].look}>
        {title ?? <Name name={name} />}
      </span>
      {mark && <MarkSign mark={mark} />}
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
  const {
    selected,
    naming,
    marks,
    ignored,
    folder: { path },
  } = hands
  // Most rows stay as they were while the selection moves through the folder.
  const rows = useMemo(
    () =>
      entries.map((entry) => {
        const file = childOf(path, entry.name)
        return {
          ...entry,
          id: entry.name,
          mark: marks.get(file),
          isIgnored: ignored.has(file),
          isChosen: false,
          isAfter: false,
          isBefore: false,
          isNaming: false,
          to: undefined,
        }
      }),
    [entries, path, marks, ignored],
  )
  const items = useMemo(
    () =>
      rows.map((row, i) => {
        const isChosen = selected.has(row.name)
        const isNaming = naming?.name === row.name
        if (!isChosen && !isNaming) return row
        return {
          ...row,
          isChosen,
          isAfter: isChosen && i > 0 && selected.has(rows[i - 1]!.name),
          isBefore: isChosen && i + 1 < rows.length && selected.has(rows[i + 1]!.name),
          ...(isNaming && { isNaming, to: naming.to }),
        }
      }),
    [rows, selected, naming],
  )
  return (
    <div data-part="list">
      <KeptList
        ref={list}
        keptAs={hands.keptAs}
        items={items}
        samples={samples}
        height={(_row, _width, by) => (isBare ? by.bare : by.row)}
        choice={{
          listId: `${hands.label} list`,
          label: "Files",
          chosen: hands.chosen.last,
          optionId: (name) => idOf(hands, name),
        }}
      >
        {({ mark, isIgnored, isChosen, isAfter, isBefore, isNaming, to, id: name, ...entry }) => (
          <Item entry={entry} hands={hands}>
            <Row
              entry={entry}
              mark={mark}
              isIgnored={isIgnored}
              isChosen={isChosen}
              isAfter={isAfter}
              isBefore={isBefore}
              isBare={isBare}
              title={
                isNaming ? (
                  to !== undefined ? (
                    <Name name={to} />
                  ) : (
                    <NameField name={name} written={hands.written} onName={hands.onName} />
                  )
                ) : undefined
              }
              onPick={() => hands.onChoose(name, "too")}
              onUnfold={hands.onUnfold && ((isDeep) => hands.onUnfold?.(name, isDeep))}
            />
          </Item>
        )}
      </KeptList>
    </div>
  )
}

const PARTS: [Sort, part: string][] = [
  ["name", "name"],
  ["changed", "when"],
  ["size", "size"],
  ["kind", "kind"],
]

/** Over the list: what each column is, and a press puts it in that order. */
export function RowsHead() {
  const [{ order }, setLayout] = useLayout()
  return (
    <div data-part="columns-head">
      {PARTS.map(([by, part]) => (
        <button
          key={by}
          type="button"
          data-part={part}
          aria-pressed={order.by === by}
          aria-label={`Sort by ${SORT_NAMES[by].toLowerCase()}`}
          onClick={() => setLayout({ order: orderBy(order, by) })}
        >
          {SORT_NAMES[by]}
          {order.by === by && (order.down ? <ChevronDownIcon aria-hidden /> : <ChevronUpIcon aria-hidden />)}
        </button>
      ))}
    </div>
  )
}
