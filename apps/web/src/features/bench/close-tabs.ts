import { type BenchTab, REOPENS_BY_ID } from "@veynode/protocol"

import { fileDrafts } from "../../data/file-drafts"
import { Disconnected } from "../../data/link"
import type { Place } from "../../data/nodes"
import { tell } from "../../shell/tell"
import { shownIn } from "./files/look"
import { titleOf } from "./look"
import { splitPath } from "./paths"

/** What ends with its tab, is deleted, or was not saved: any other tab can be opened again as it was. */
const ENDS = {
  terminal: { title: "Terminal closed", sticker: "terminal" },
  chat: { title: "Side chat closed", sticker: "cards" },
  /** With changes that are not saved. They are there again whenever the file is opened. */
  file: { title: "Closed, not saved yet", sticker: "doc" },
} as const
function endOf({ view }: Place, sessionId: string, tab: BenchTab): Ending | undefined {
  if (tab.kind === "terminal" || tab.kind === "chat") return { ...ENDS[tab.kind], name: titleOf(sessionId, tab) }
  const path = tab.kind === "file" ? tab.path : tab.kind === "files" ? shownPath(view, sessionId) : undefined
  if (path === undefined || !fileDrafts.of(sessionId, path)) return undefined
  return { ...ENDS.file, name: splitPath(path)[0] }
}

/** The file that the tab with all of them shows. */
function shownPath({ sessions, global }: Place["view"], sessionId: string): string | undefined {
  const file = shownIn(sessionId)
  const session = [...sessions, ...(global ? [global.session] : [])].find(({ id }) => id === sessionId)
  return file !== undefined && session ? `${session.cwd}/${file}` : undefined
}

/** Tabs of one session. */
export type Closing = { place: Place; sessionId: string; tabs: BenchTab[] }

/**
 * Closes tabs because the person wants it. Where something would end with them, they can take it back, with all that
 * they closed while they still could. `onBack`: they did, and it is there again.
 */
export function closeTabs(all: Closing[], onBack?: () => void): void {
  const closed = all.map(({ place, sessionId, tabs }) =>
    place.node.closeTabs(
      sessionId,
      tabs.map(({ id }) => id),
    ),
  )
  const able = all
    .filter(({ place }) => place.view.protocol >= REOPENS_BY_ID)
    // A blank one does not come back.
    .map((one) => ({ ...one, tabs: one.tabs.filter(({ kind }) => kind !== "blank") }))
  const ending = able.flatMap(({ place, sessionId, tabs }) => tabs.flatMap((tab) => endOf(place, sessionId, tab) ?? []))
  const [first] = ending
  // Not in the first script. Without it they are closed all the same.
  const offered =
    first &&
    import("./undo-close").then(
      ({ offerUndo }) => offerUndo(first, able, ending, onBack),
      () => undefined,
    )
  Promise.all(closed).catch((error: Error) => {
    // Without a connection nobody knows whether the node has heard of it.
    if (!(error instanceof Disconnected)) void offered?.then((takeAway) => takeAway?.())
    tell(error)
  })
}

export type Ending = (typeof ENDS)[keyof typeof ENDS] & { name: string }
