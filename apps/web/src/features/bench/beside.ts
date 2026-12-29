import { createContext } from "react"

import { type Arrangement, moveOver, panesOf, type Side, splitOff } from "./split"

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

export const putBeside = (now: Arrangement, tab: string, { pane, side }: Beside): Arrangement =>
  side ? splitOff(now, tab, pane, side) : moveOver(now, tab, pane)

/** For what is in a tab: puts another tab, by its id, next to it. Undefined where there is no room, as on a phone. */
export const BesideContext = createContext<((tabId: string) => void) | undefined>(undefined)
