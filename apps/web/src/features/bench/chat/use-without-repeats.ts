import { appKey, type Timeline, withoutRepeats } from "@veynode/chat/log"
import { serverKey } from "@veynode/protocol"
import { useMemo, useSyncExternalStore } from "react"

import { nodes } from "../../../data/node"

/** The timeline as a chat shows it: an App that a person can also open by themselves goes on, and has one card. */
export function useWithoutRepeats(sessionId: string, timeline: Timeline): Timeline {
  const lasting = useLasting(sessionId)
  return useMemo(() => withoutRepeats(timeline, lasting), [timeline, lasting])
}

/** The Apps that go on by themselves, by their `appKey`. */
export function useLasting(sessionId: string): ReadonlySet<string> {
  // As a text it is another one only when something in it is, and not with all that is heard of the computers.
  const read = () => JSON.stringify(lastingFor(sessionId))
  const lasting = useSyncExternalStore(nodes.subscribe, read, read)
  return useMemo(() => new Set(JSON.parse(lasting) as string[]), [lasting])
}

function lastingFor(sessionId: string): string[] {
  const own = nodes.of(sessionId)
  return nodes
    .view()
    .places.filter((place) => place === own || place.device !== undefined)
    .flatMap((place) =>
      place.view.servers.flatMap(({ name, entries = [] }) =>
        entries.map(({ tool }) => appKey(serverKey(name, place === own ? undefined : place.device), tool)),
      ),
    )
}
