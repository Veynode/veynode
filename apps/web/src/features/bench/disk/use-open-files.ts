import type { Params } from "@veynode/protocol"

import { nodes } from "../../../data/node"
import { useOpenTabThere } from "../../../shell/server-sign-in"
import { tell } from "../../../shell/tell"
import { usePoint } from "../pointed"
import { useBringGlobalTab } from "../global-tabs"
import { useBringTab } from "../use-tabs"
import type { Files } from "./held"
import { placeOf } from "./transfer"

/** Opens what was let go over a strip of tabs, each in a tab of its own. `chat`: whose strip it is, or of none. */
export function useOpenFiles(chat: string | undefined) {
  const open = useOpenTabThere()
  const point = usePoint()
  const bringBeside = useBringTab(chat ?? "")
  const bringInGlobal = useBringGlobalTab()
  return async ({ held: { from, paths }, folders }: Files): Promise<void> => {
    const place = placeOf(from)
    const sessionId = chat ?? place?.view.global?.session.id
    if (!place || sessionId === undefined) return
    const of = place === nodes.of(sessionId) ? {} : { of: place.device }
    const bring = chat === undefined ? bringInGlobal(sessionId) : bringBeside()
    let last: string | undefined
    try {
      // One after the other, so that they stand in their order.
      for (const path of paths) {
        const isFolder = folders.includes(path)
        if (!isFolder) point(sessionId, path)
        const what = isFolder ? { kind: "disk", path, ...of } : { kind: "file", path, chosen: true }
        // oxlint-disable-next-line no-await-in-loop
        last = await open({ sessionId, ...what } as Params<"bench/open">)
      }
    } catch (error) {
      tell(error as Error)
    }
    if (last !== undefined) bring(last)
  }
}
