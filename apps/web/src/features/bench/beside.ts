import { createContext } from "react"

import { type Arrangement, moveOver, panesOf, paneWith, type Side, splitOff } from "./split"

/** Next to a pane: a new one on that side of it, or, without a side, another one that is there. */
export type Beside = { pane: number; side?: Side }

/** Where a new tab is seen together with this pane: on its right, or else under it, or in the next one. */
export function besideOf({ layout }: Arrangement, pane: number, sides: readonly Side[]): Beside | undefined {
  const side = (["right", "bottom"] as const).find((one) => sides.includes(one))
  if (side) return { pane, side }
  const all = panesOf(layout).map(({ id }) => id)
  const next = all[(all.indexOf(pane) + 1) % all.length]
  return next === undefined || next === pane ? undefined : { pane: next }
}

/** `joins`: it stays where it is seen together with this pane already, and else comes to one that is there. */
export function putBeside(now: Arrangement, tab: string, { pane, side }: Beside, joins = false): Arrangement {
  if (!side) return moveOver(now, tab, pane)
  if (!joins) return splitOff(now, tab, pane, side)
  const there = paneWith(now, tab)
  if (there && there.id !== pane) return now
  const next = besideOf(now, pane, [])
  return next ? moveOver(now, tab, next.pane) : splitOff(now, tab, pane, side)
}

/** Another tab, by its id: puts it next to this one, or says whether it is in another pane. `joins`: as in `putBeside`. */
export type Besides = { put: (tabId: string, joins?: boolean) => void; has: (tabId: string) => boolean }

/** For what is in a tab. Undefined where there is no room for one next to it, as on a phone. */
export const BesideContext = createContext<Besides | undefined>(undefined)
