import { PINS_SINCE, type Session } from "@veynode/protocol"

import { usePlace } from "../../data/node"
import type { Place } from "../../data/nodes"
import { tell } from "../../shell/tell"
import { taken } from "./taken"

/** Whether chats can be pinned on that computer now. */
export const takesPins = ({ view }: Pick<Place, "view">): boolean =>
  view.status === "online" && view.protocol >= PINS_SINCE

export const setPinned = (node: Place["node"], { id }: Session, pinned: boolean): void =>
  void node.request("session/pin", { sessionId: id, pinned }).then(
    () => pinned && taken("pinned"),
    (error: unknown) => tell(error as Error),
  )

/** Keeps a chat at the top of the list, or lets it go. Undefined where that cannot be. */
export function usePin(session: Session | undefined) {
  const { node, view } = usePlace(session?.id ?? "")
  if (!session || session.parentSessionId !== undefined || session.archivedAt !== undefined) return undefined
  if (!takesPins({ view })) return undefined
  const pinned = session.pinnedAt !== undefined
  return { isPinned: pinned, change: () => setPinned(node, session, !pinned) }
}
