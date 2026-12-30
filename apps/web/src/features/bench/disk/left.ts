import type { VirtualListPosition } from "@veynode/virtual-list"

import type { Hands } from "./Item"

/** How far down each tab was in its folder, for as long as this page is there. In another folder it begins at the top. */
const left = new Map<string, { folder: string; at: VirtualListPosition | undefined }>()

type Where = Pick<Hands, "label" | "folder">
/** Of columns the last is a list too: a phone's layout has it as that. */
export type Kept = "list" | "icons"

const folderOf = ({ folder }: Where, view: Kept): string => `${view} ${folder.on} ${folder.path}`

/** The person has scrolled in it: it opens there and not at what is chosen. */
export const isLeft = (hands: Where, view: Kept): boolean => left.get(hands.label)?.folder === folderOf(hands, view)

export const wasAt = (hands: Where, view: Kept): VirtualListPosition | undefined => {
  const last = left.get(hands.label)
  return last?.folder === folderOf(hands, view) ? last.at : undefined
}

export const noteAt = (hands: Where, view: Kept, at: VirtualListPosition | undefined): void => {
  left.set(hands.label, { folder: folderOf(hands, view), at })
}
