import type { RefObject } from "react"

import { type Box, type Drop, type Held, isIn, type Point, useDropZone, within } from "./carry"
import { BELOW_SHARE, type Side, sideAt } from "./split"

/** To a pane, or to a new one on that side of it. */
export type PlaceInBench = { pane: number; side?: Side }

const halfOf = ({ left, top, width, height }: Box, side: Side): Box => {
  const across = side === "left" || side === "right"
  const half = { width: across ? width / 2 : width, height: across ? height : height / 2 }
  return {
    ...half,
    left: side === "right" ? left + half.width : left,
    top: side === "bottom" ? top + half.height : top,
  }
}

/** Whether this is what is seen there, under what is held: nothing lies over it, such as the sidebar or a dialog. */
export function isSeenAt(element: Element, { x, y }: Point): boolean {
  const top = document.elementsFromPoint(x, y).find((one) => !one.closest("[data-carried]"))
  return top !== undefined && element.contains(top)
}

/** What becomes of one of its tabs over the bench: it splits a pane at its edge, and goes to another pane elsewhere. */
export function useBenchZone({
  idOf,
  panes,
  sidesOf,
  onLand,
  joins,
  under,
}: {
  /** What the strips call a tab that is held. Undefined: it is not one of these. */
  idOf: (held: Held) => string | undefined
  /** The box of the panes, each of which is marked with `data-pane`. */
  panes: RefObject<HTMLElement | null>
  /** Where a pane can be split for this tab. */
  sidesOf: (tab: string, pane: number) => Side[]
  onLand: (tab: string, to: PlaceInBench) => void
  /** How a tab of another window that is not one of these comes to them. Null: it cannot. */
  joins: (held: Held) => (() => void) | null
  /** Under the chat: where the pane there is drawn, and what becomes of a tab at the chat's lower edge if there is none. */
  under?: { host: HTMLElement | null; onLand: ((tab: string) => void) | undefined }
}): void {
  useDropZone("bench", (held, point) => {
    const id = idOf(held)
    if (id === undefined && !held.isAfar) return undefined
    const over = [panes.current, under?.host]
      .flatMap((box) => [...(box?.querySelectorAll<HTMLElement>("[data-pane]") ?? [])])
      .find((one) => isIn(point, one.getBoundingClientRect()))
    if (id === undefined) {
      if (!over || !isSeenAt(over, point)) return undefined
      const land = joins(held)
      const box = within(over.getBoundingClientRect())
      return land && { key: "bench joins", look: "room", box, leaves: true, land }
    }
    if (!over) {
      const chat = under?.onLand && under.host?.parentElement?.getBoundingClientRect()
      if (!chat || !isIn(point, chat) || point.y < chat.bottom - chat.height / 3) return undefined
      const height = chat.height * BELOW_SHARE
      return {
        key: "bench below",
        look: "room",
        box: within({ left: chat.left, top: chat.bottom - height, width: chat.width, height }),
        leaves: false,
        land: () => under.onLand?.(id),
      }
    }
    const pane = Number(over.dataset.pane)
    const drop = (to: PlaceInBench, box: Box): Drop => ({
      key: ["bench", pane, to.side].join(" "),
      look: "room",
      box: within(box),
      leaves: false,
      land: () => onLand(id, to),
    })
    const shown = over.querySelector("[data-content]")?.getBoundingClientRect()
    const side = shown && sideAt(point, shown, sidesOf(id, pane))
    if (shown && side) return drop({ pane, side }, halfOf(shown, side))
    return over.querySelector(`[data-tab="${CSS.escape(id)}"]`) ? null : drop({ pane }, over.getBoundingClientRect())
  })
}
