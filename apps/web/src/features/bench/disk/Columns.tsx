import type { DiskEntry } from "@veynode/protocol"
import { type CSSProperties, Fragment, type PointerEvent, type Ref, useLayoutEffect, useRef } from "react"

import { Disconnected } from "../../../data/link"
import { type Place, placeKey } from "../../../data/nodes"
import { NOTHING } from "./chosen"
import { dropsAt } from "./held"
import type { Hands, ViewHandle } from "./Item"
import { Facts, Preview, Several } from "./Preview"
import { DiskRows } from "./Rows"
import { COLUMN } from "./layout"
import { useLayout, useShown } from "./shown"
import { childOf } from "./where"

type HandsOf = (folder: string, entries: DiskEntry[], chosen: Hands["chosen"]) => Hands

/**
 * Each folder on the way beside the one it is in. What is chosen in the last one is shown after it: what is in that
 * folder, or in that file.
 */
export function DiskColumns({
  ref,
  place,
  way,
  picked,
  chosen,
  handsOf,
}: {
  ref: Ref<ViewHandle>
  place: Place
  /** The folders, down to the one the tab is at. */
  way: string[]
  picked: DiskEntry[]
  chosen: Hands["chosen"]
  handsOf: HandsOf
}) {
  const box = useRef<HTMLDivElement>(null)
  const [{ column, widths }, setLayout] = useLayout()
  const keyOf = (folder: string) => JSON.stringify([placeKey(place), folder])
  const widthAt = (folder: string) => widths[keyOf(folder)]
  const path = way.at(-1)!
  const only = chosen.names.length === 1 ? picked[0] : undefined
  const several = chosen.names.length > 1 ? picked : []
  const inside = only && childOf(path, only.name)
  const isSeveral = several.length > 1
  // What was chosen last is at the end.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    el.scrollLeft = el.scrollWidth
    // In a narrower view as well, if it was in view.
    let wide = el.clientWidth
    const sizes = new ResizeObserver(() => {
      if (el.scrollLeft + wide >= el.scrollWidth - 1) el.scrollLeft = el.scrollWidth
      wide = el.clientWidth
    })
    sizes.observe(el)
    return () => sizes.disconnect()
  }, [path, inside, isSeveral])
  return (
    <div ref={box} data-part="columns" data-scrolls-aside="" style={{ "--column": `${column}px` } as CSSProperties}>
      {way.map((folder, i) => {
        const next = way[i + 1]
        const isLast = next === undefined
        return (
          <Fragment key={folder}>
            <Column
              {...(isLast && { ref })}
              place={place}
              folder={folder}
              chosen={isLast ? chosen : undefined}
              next={next}
              handsOf={handsOf}
              wide={widthAt(folder)}
            />
            <Edge
              onWide={(width, all) => {
                const key = keyOf(folder)
                setLayout(all ? { column: width, widths: {} } : { widths: { ...widths, [key]: width } })
              }}
            />
          </Fragment>
        )
      })}
      {only?.folder && <Column key={inside} place={place} folder={inside!} wide={widthAt(inside!)} handsOf={handsOf} />}
      {isSeveral && (
        <div data-part="column" data-look="">
          <Several entries={several} />
        </div>
      )}
      {only && !only.folder && (
        <div data-part="column" data-look="">
          <Preview place={place} path={inside!} entry={only} />
          <Facts entry={only} />
        </div>
      )}
    </div>
  )
}

function Column({
  ref,
  place,
  folder,
  chosen,
  next,
  handsOf,
  wide,
}: {
  ref?: Ref<ViewHandle>
  place: Place
  folder: string
  chosen?: Hands["chosen"] | undefined
  /** The folder in it that the next column shows. */
  next?: string | undefined
  handsOf: HandsOf
  /** In px, if not as the others. */
  wide?: number | undefined
}) {
  const { data, error, entries } = useShown(place, folder)
  const why = error?.message
  const isGone = error && !(error instanceof Disconnected)
  const child = next && entries.find(({ name }) => childOf(folder, name) === next)?.name
  const here = chosen ?? (child ? { names: [child], last: child, from: child } : NOTHING)
  const hands = handsOf(folder, entries, here)
  return (
    <div
      data-part="column"
      data-front={chosen ? "" : undefined}
      data-scrolls=""
      data-in={folder}
      style={wide === undefined ? undefined : ({ "--column": `${wide}px` } as CSSProperties)}
      onPointerDown={hands.onBand}
      {...dropsAt(hands.folder, "room")}
    >
      {data && !isGone && entries.length > 0 ? (
        <DiskRows {...(ref && { ref })} entries={entries} hands={hands} isBare />
      ) : (
        (data || error) && <p>{data?.isKept && !isGone ? "macOS keeps this from Veynode" : (why ?? "Nothing here")}</p>
      )}
    </div>
  )
}

/** What a row has beside its name, in px. */
const BESIDE_NAME = 76

/** So wide that the longest name that is drawn in it is seen whole. */
function fitting(column: Element): number {
  const text = document.createRange()
  const widths = [...column.querySelectorAll("[data-part=name]")].map((name) => {
    // Its two parts, as the first may be cut off.
    const parts = name.childElementCount > 0 ? [...name.children] : [name]
    return parts.reduce((sum, part) => {
      text.selectNodeContents(part)
      return sum + text.getBoundingClientRect().width
    }, 0)
  })
  return Math.ceil(Math.max(0, ...widths)) + BESIDE_NAME
}

const within = (wide: number) => Math.min(COLUMN.most, Math.max(COLUMN.least, wide))

type Drag = { edge: HTMLDivElement; width: number; all: boolean }

/** Only the boxes change during a drag. Clearing the inline width restores each saved width,
 * including when Alt is released before the pointer. */
function preview({ edge, width, all }: Drag, clear = false) {
  const columns = edge.parentElement?.querySelectorAll<HTMLElement>(":scope > [data-part=column]")
  if (!columns) return
  const own = edge.previousElementSibling
  for (const column of columns) {
    column.style.width = !clear && (all || column === own) ? `${width}px` : ""
  }
}

/** At the end of a column, to make it wider or narrower: with Alt all of them. Twice makes room for its names. */
function Edge({ onWide }: { onWide: (to: number, isAll: boolean) => void }) {
  const last = useRef<Drag>(undefined)
  // The preview beside the last column may change while the pointer is held.
  useLayoutEffect(() => {
    if (last.current) preview(last.current)
    return () => {
      if (last.current) preview(last.current, true)
    }
  })
  return (
    <div
      data-part="edge"
      // It is no press beside the files, which would let go of what is chosen.
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => onWide(within(fitting(e.currentTarget.previousElementSibling!)), e.altKey)}
      onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.dataset.from = String(e.currentTarget.previousElementSibling!.clientWidth + 1 - e.clientX)
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
        const width = within(Number(e.currentTarget.dataset.from) + e.clientX)
        last.current = { edge: e.currentTarget, width, all: e.altKey }
        preview(last.current)
      }}
      onLostPointerCapture={() => {
        if (!last.current) return
        preview(last.current, true)
        onWide(last.current.width, last.current.all)
        last.current = undefined
      }}
    />
  )
}
