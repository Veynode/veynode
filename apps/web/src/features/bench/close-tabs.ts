import type { BenchTab } from "@veynode/protocol"

import { nodes } from "../../data/node"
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
  for (const tab of all.flatMap(({ tabs }) => tabs)) {
    if (tab.kind !== "far") continue
    const { node } = nodes.of(tab.of)
    // Of a computer that is away it stays there, in Tabs.
    if (node.has(tab.of)) node.closeTabs(tab.of, [tab.tab]).catch(() => {})
  }
}
