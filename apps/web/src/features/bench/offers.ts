import type { OwnApp } from "@veynode/protocol"
import type { StickerKind } from "@veynode/ui"

import type { Place } from "../../data/nodes"
import { canBrowse } from "./disk/queries"
import { homeOf } from "./disk/where"

/** What a tab can become, without what is drawn in it (kinds.tsx): New has these too. */

export type Offer = {
  what:
    | { kind: "terminal" | "chat" | "details" | "files" | "desktop" | "web" }
    | { kind: "own"; app: OwnApp }
    | { kind: "screen"; of: string; name: string }
    | { kind: "far"; of: string; name: string; what: { kind: "terminal" | "web" } }
    | { kind: "disk"; path: string; of?: string | undefined }
  title: string
  sticker: StickerKind
}

/** What shows or asks about the conversation or its folder, and is not a thing of a computer. */
export const isOfSession = ({ what }: Offer): boolean =>
  what.kind === "details" || what.kind === "own" || what.kind === "chat"

export const desktop: Offer = {
  what: { kind: "desktop" },
  title: "Desktop",
  sticker: "monitor",
}

export const web: Offer = {
  what: { kind: "web" },
  title: "Browser",
  sticker: "globe",
}

export const terminal: Offer = {
  what: { kind: "terminal" },
  title: "Terminal",
  sticker: "terminal",
}

/** The screen of another computer beside a chat. `of`: its Global. */
export const screenOf = (of: string, name: string): Offer => ({ ...desktop, what: { kind: "screen", of, name } })

/** What runs on another computer, beside a chat. `place`: that one, which has said what its Global is. */
export function farFrom({ name, view: { global, webEngines } }: Place): Offer[] {
  if (!global) return []
  const of = global.session.id
  return [terminal, ...(webEngines === undefined ? [] : [web])].map((offer) => ({
    ...offer,
    what: { kind: "far", of, name, what: { kind: offer === web ? "web" : "terminal" } },
  }))
}

/**
 * The files of a whole computer, for the person only. `beside`: the chat's computer, where it is beside a chat, and the
 * folder it begins with there. Nothing where one of them is too old.
 */
export function diskOf(place: Place, beside?: { own: Place; path: string }): Offer[] {
  const path = beside?.own === place ? beside.path : homeOf(place)
  if (path === undefined || !canBrowse(place) || (beside && !canBrowse(beside.own))) return []
  if (beside && beside.own !== place && place.device === undefined) return []
  const of = beside && beside.own !== place ? { of: place.device } : {}
  return [{ what: { kind: "disk", path, ...of }, title: "Files", sticker: "folder" }]
}

/** What a blank page of Global can become, besides an App. */
export const offeredAlone = ({
  disk,
  hasDesktop,
  hasWeb,
}: {
  disk: Offer[]
  hasDesktop: boolean
  hasWeb: boolean
}): Offer[] => [...disk, terminal, ...(hasWeb ? [web] : []), ...(hasDesktop ? [desktop] : [])]
