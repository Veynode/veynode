import type { DiskEntry } from "@veynode/protocol"
import { type CSSProperties, Fragment, type PointerEvent, type Ref, useLayoutEffect, useRef, useState } from "react"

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
  chosen,
  handsOf,
}: {
  ref: Ref<ViewHandle>
  place: Place
  /** The folders, down to the one the tab is at. */
  way: string[]
  chosen: Hands["chosen"]
  handsOf: HandsOf
}) {
  const box = useRef<HTMLDivElement>(null)
  const [{ column, widths }, setLayout] = useLayout()
  // Draw while dragging, write to storage once on release.
  const [drag, setDrag] = useState<{ key: string; width: number; all: boolean }>()
  const usual = drag?.all ? drag.width : column
  const widthAt = (folder: string) => {
    const key = JSON.stringify([placeKey(place), folder])
    return drag?.all ? undefined : drag?.key === key ? drag.width : widths[key]
  }
  const path = way.at(-1)!
  const { entries } = useShown(place, path)
  const only = chosen.names.length === 1 ? entries.find(({ name }) => name === chosen.names[0]) : undefined
  const several = chosen.names.length > 1 ? entries.filter(({ name }) => chosen.names.includes(name)) : []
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
    <div ref={box} data-part="columns" data-scrolls-aside="" style={{ "--column": `${usual}px` } as CSSProperties}>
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
              onWide={(width, all, done) => {
                const key = JSON.stringify([placeKey(place), folder])
                if (!done) return setDrag({ key, width, all })
                setDrag(undefined)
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

/** At the end of a column, to make it wider or narrower: with Alt all of them. Twice makes room for its names. */
function Edge({ onWide }: { onWide: (to: number, isAll: boolean, done: boolean) => void }) {
  const last = useRef<{ width: number; all: boolean }>(undefined)
  return (
    <div
      data-part="edge"
      // It is no press beside the files, which would let go of what is chosen.
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => onWide(within(fitting(e.currentTarget.previousElementSibling!)), e.altKey, true)}
      onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.dataset.from = String(e.currentTarget.previousElementSibling!.clientWidth + 1 - e.clientX)
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
        const width = within(Number(e.currentTarget.dataset.from) + e.clientX)
        last.current = { width, all: e.altKey }
        onWide(width, e.altKey, false)
      }}
      onLostPointerCapture={() => {
        if (last.current) onWide(last.current.width, last.current.all, true)
        last.current = undefined
      }}
    />
  )
}
