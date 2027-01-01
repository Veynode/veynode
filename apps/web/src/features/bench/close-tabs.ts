import { type BenchTab, REOPENS_BY_ID } from "@veynode/protocol"

import { fileDrafts } from "../../data/file-drafts"
import { Disconnected } from "../../data/link"
import type { Place } from "../../data/nodes"
import { tell } from "../../shell/tell"
import { seenIn } from "./files/look"
import { splitPath } from "./paths"

/** What ends with its tab, is deleted, or was not saved: any other tab can be opened again as it was. */
const ENDS = {
  terminal: { title: "Terminal closed", sticker: "terminal" },
  chat: { title: "Side chat closed", sticker: "cards" },
  /** With changes that are not saved. They are there again whenever the file is opened. */
  file: { title: "Closed, not saved yet", sticker: "doc" },
} as const

/** `closed`: the tabs that are closed with it. */
function endsOf({ node }: Place, sessionId: string, tab: BenchTab, closed: BenchTab[]): Ending[] {
  const view = node.view()
  // It is among the closed ones of its session, and works on.
  if (tab.kind === "chat" && view.sides.some(({ id, full }) => id === tab.sessionId && full)) return []
  if (tab.kind === "terminal" || tab.kind === "chat") return [{ ...ENDS[tab.kind], name: tab.title }]
  const isUnsaved = (path: string) => fileDrafts.of(sessionId, path) !== undefined
  const unsaved = (path: string): Ending => ({ ...ENDS.file, name: splitPath(path)[0] })
  if (tab.kind === "file") return isUnsaved(tab.path) ? [unsaved(tab.path)] : []
  if (tab.kind !== "files") return []
  const { sessions, global } = view
  const session = [...sessions, ...(global ? [global.session] : [])].find(({ id }) => id === sessionId)
  if (!session) return []
  // One with a tab of its own is still open there, or closed with that.
  const own = [...node.session(sessionId).state.bench.tabs, ...closed].map((one) => one.kind === "file" && one.path)
  return [...seenIn(sessionId)]
    .map((file) => `${session.cwd}/${file}`)
    .filter((path) => isUnsaved(path) && !own.includes(path))
    .map(unsaved)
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
  const ending = able.flatMap(({ place, sessionId, tabs }) =>
    tabs.flatMap((tab) => endsOf(place, sessionId, tab, tabs)),
  )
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
