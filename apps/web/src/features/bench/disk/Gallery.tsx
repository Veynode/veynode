import type { DiskEntry } from "@veynode/protocol"
import { type Ref, useEffectEvent, useImperativeHandle, useLayoutEffect, useRef, useState } from "react"

import type { Place } from "../../../data/nodes"
import { strips } from "../left"
import { type Hands, Item, type ViewHandle } from "./Item"
import { Facts, Preview, Several, Thumb } from "./Preview"
import { childOf } from "./where"

/** So wide is one in the strip, in px, as in disk.css. */
const WIDE = 72
/** So many more are drawn on each side of those that are seen. */
const MORE = 4

/** One of them large, and all of them in a strip under it. */
export function DiskGallery({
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
  const strip = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState({ from: 0, to: 0 })
  const look = () => {
    const { scrollLeft, clientWidth } = strip.current!
    const from = Math.max(0, Math.floor(scrollLeft / WIDE) - MORE)
    const to = Math.ceil((scrollLeft + clientWidth) / WIDE) + MORE
    setSeen((now) => (now.from === from && now.to === to ? now : { from, to }))
  }
  const show = (name: string | undefined) => {
    const at = entries.findIndex((one) => one.name === name)
    const box = strip.current
    if (box && at >= 0) box.scrollLeft = at * WIDE - (box.clientWidth - WIDE) / 2
  }
  /** The chosen one stays in view, if it was. */
  const keep = useEffectEvent((wide: number) => {
    const { scrollLeft, clientWidth } = strip.current!
    const at = entries.findIndex(({ name }) => name === hands.chosen.last) * WIDE
    const isIn = (width: number) => at >= scrollLeft - 1 && at + WIDE <= scrollLeft + width + 1
    if (at >= 0 && isIn(wide) && !isIn(clientWidth)) show(hands.chosen.last)
  })
  // Where it was left in this folder.
  useLayoutEffect(() => {
    strip.current!.scrollLeft = strips.get(hands.keptAs) ?? 0
    look()
  }, [hands.keptAs])
  useLayoutEffect(() => {
    let wide = strip.current!.clientWidth
    const watch = new ResizeObserver(() => {
      keep(wide)
      wide = strip.current?.clientWidth ?? wide
      look()
    })
    watch.observe(strip.current!)
    return () => watch.disconnect()
  }, [])
  useImperativeHandle(ref, () => ({ scrollTo: show }))
  const { chosen, folder } = hands
  const large = entries.find(({ name }) => name === chosen.last) ?? entries[0]!
  const pathOf = ({ name }: DiskEntry) => childOf(folder.path, name)
  return (
    <div data-part="gallery">
      {chosen.names.length > 1 ? (
        <Several entries={entries.filter(({ name }) => chosen.names.includes(name))} />
      ) : (
        <>
          <Preview key={large.name} place={place} path={pathOf(large)} entry={large} />
          <Facts entry={large} />
        </>
      )}
      <div
        ref={strip}
        data-part="strip"
        data-scrolls-aside=""
        role="listbox"
        aria-label="Files"
        aria-multiselectable
        onScroll={() => {
          strips.set(hands.keptAs, strip.current!.scrollLeft)
          look()
        }}
      >
        <div style={{ width: entries.length * WIDE }}>
          {entries.slice(seen.from, seen.to).map((entry, i) => (
            <div key={entry.name} data-part="still" style={{ left: (seen.from + i) * WIDE }}>
              <Item entry={entry} hands={hands} isOption>
                <div data-part="cell" data-chosen={chosen.names.includes(entry.name) ? "" : undefined}>
                  <Thumb place={place} path={pathOf(entry)} entry={entry} size={40} />
                </div>
              </Item>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
