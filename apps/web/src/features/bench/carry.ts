import type { BenchTab } from "@veynode/protocol"
import { useEffect, useLayoutEffect, useRef } from "react"

export type Point = { x: number; y: number }
export type Box = { left: number; top: number; width: number; height: number }

/**
 * A tab that the person drags, and the session it is of: Global's for one that is there. `isAfar`: it is dragged in
 * another window of `vn desktop`, and held over this one.
 */
export type Held = { sessionId: string; tab: BenchTab; isAfar?: boolean }
/** What becomes of a tab that is let go now. */
export type Drop = {
  /** Another one: something else becomes of it. */
  key: string
  /** The room it gets, or the row of the list that takes it. */
  look: "room" | "row"
  /** In the window. */
  box: Box
  /** Its own session goes on without it. */
  leaves: boolean
  land: () => void
}
/** Undefined: the point is not in this part of the window. Null: it is, and nothing comes of the tab there. */
type Zone = (held: Held, at: Point) => Drop | null | undefined

/** The parts of the window that take a tab. */
const PARTS = ["bench", "chat", "chat row", "global"] as const
const zones = new Map<(typeof PARTS)[number], { readonly current: Zone }>()

/** Has this part of the window take tabs, from wherever they come. `isOn`: false while its page is not in front. */
export function useDropZone(part: (typeof PARTS)[number], zone: Zone, isOn = true): void {
  const now = useRef(zone)
  useLayoutEffect(() => {
    now.current = zone
  })
  useEffect(() => {
    if (!isOn) return
    zones.set(part, now)
    return () => {
      if (zones.get(part) === now) zones.delete(part)
    }
  }, [part, isOn])
}

/** What the parts make of a tab that is held at this point. */
export function dropAt(held: Held, at: Point): Drop | undefined {
  for (const part of PARTS) {
    const drop = zones.get(part)?.current(held, at)
    if (drop !== undefined) return drop ?? undefined
  }
  return undefined
}

export const isIn = ({ x, y }: Point, { left, top, width, height }: Box): boolean =>
  x >= left && x <= left + width && y >= top && y <= top + height

/** How far the picture of a room stands clear of its edges, in px. */
const GAP = 8
export const within = ({ left, top, width, height }: Box): Box => ({
  left: left + GAP,
  top: top + GAP,
  width: width - 2 * GAP,
  height: height - 2 * GAP,
})
