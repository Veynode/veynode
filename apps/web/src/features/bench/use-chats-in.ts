import { type BenchTab, type Session, tabOfTakeover } from "@veynode/protocol"

import { sameList } from "../../data/by-frame"
import { nodes, useOfNodes, useOften, usePlace } from "../../data/node"

/** The other chats of a session, those too whose tab was closed. Not the side chats. */
export function useChatsIn(sessionId: string): Session[] {
  return useOfNodes(() => {
    const { sides } = nodes.of(sessionId).node.view()
    return sides.filter((one) => one.full && one.parentSessionId === sessionId)
  }, sameList)
}

/** The chat in this tab, if it is one like any other. */
export function useChatOf(sessionId: string, tab: BenchTab): Session | undefined {
  return useOften(usePlace(sessionId), ({ sides }) =>
    tab.kind === "chat" ? sides.find((one) => one.full && one.id === tab.sessionId) : undefined,
  )
}

/** The session, or that chat in it whose agent wants something done in this tab. */
export function useAskedIn(session: Session, tabId: string): Session | undefined {
  return [session, ...useChatsIn(session.id)].find(
    ({ takeover }) => takeover !== undefined && tabOfTakeover(takeover) === tabId,
  )
}
