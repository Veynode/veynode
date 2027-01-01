import type { BenchTab } from "@veynode/protocol"

import type { Place } from "../../data/nodes"
import { tell } from "../../shell/tell"

/** Tabs of one session. */
type Closing = { place: Place; sessionId: string; tabs: BenchTab[] }

/** Closes tabs because the person wants it, and says nothing: for a minute the menu of the tabs brings them back. */
export function closeTabs(all: Closing[]): void {
  const closed = all.map(({ place, sessionId, tabs }) =>
    place.node.closeTabs(
      sessionId,
      tabs.map(({ id }) => id),
    ),
  )
  Promise.all(closed).catch(tell)
}
