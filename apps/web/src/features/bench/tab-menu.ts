import { type Arrangement, panesOf, paneWith, type Side } from "./split"

/** What can be done with a tab: in the strip's menu, and on a phone in a dialog. */
export const KEEP = "Keep this tab"
export const CLOSE = "Close"
export const CLOSE_OTHERS = "Close others"
export const CLOSE_RIGHT = "Close tabs to the right"
export const REOPEN = "Reopen closed tab"
export const MOVE_TO_GLOBAL = "Move to Tabs"
export const MOVE_TO_CHAT = "Move to chat"
export const RENAME_CHAT = "Rename chat"
export const DELETE_CHAT = "Delete chat"

export { paramOf } from "../../shell/tab-param"
export function tabIn(param: string | undefined): { sessionId: string; tabId: string } {
  const [sessionId = "", ...rest] = (param ?? "").split(":")
  return { sessionId, tabId: rest.join(":") }
}

/** The grid is over the page then, which stays at its tab until that is left. */
export const isInGrid = (overlays: readonly { id: string }[]): boolean => overlays.some(({ id }) => id === "tabs")

/** Which other pane a tab can go to, for its menu. */
export function splitPlaces(
  now: Arrangement,
  id: string,
  sidesOf: (tab: string, pane: number) => Side[],
  {
    splitOff,
    moveOver,
    moveBelow,
  }: {
    splitOff: (id: string, side: Side, beside: number) => void
    moveOver: (id: string, to: number) => void
    /** Only where there is room for it under the chat. */
    moveBelow?: ((id: string) => void) | undefined
  },
): { label: string; onChoose: () => void }[] {
  const from = paneWith(now, id)?.id ?? now.used
  const sides = sidesOf(id, from)
  const order = panesOf(now.layout).map((pane) => pane.id)
  if (from === now.below?.pane.id) return [{ label: "Move beside chat", onChoose: () => moveOver(id, order[0]!) }]
  const next = order[(order.indexOf(from) + 1) % order.length]!
  return [
    ...(sides.includes("right") ? [{ label: "Split right", onChoose: () => splitOff(id, "right", from) }] : []),
    ...(sides.includes("bottom") ? [{ label: "Split down", onChoose: () => splitOff(id, "bottom", from) }] : []),
    ...(next === from ? [] : [{ label: "Move to next pane", onChoose: () => moveOver(id, next) }]),
    ...(moveBelow ? [{ label: "Move below chat", onChoose: () => moveBelow(id) }] : []),
  ]
}

type Tabs = readonly { id: string }[]

export const othersOf = (tabs: Tabs, id: string) => tabs.map((tab) => tab.id).filter((one) => one !== id)
export const rightOf = (tabs: Tabs, id: string) =>
  tabs.slice(tabs.findIndex((tab) => tab.id === id) + 1).map((tab) => tab.id)
