import { type BenchTab, type Session, tabOfTakeover } from "@veynode/protocol"

import { usePlace } from "../../data/node"

/** The other chats of a session, those too whose tab was closed. Not the side chats. */
export function useChatsIn(sessionId: string): Session[] {
  return usePlace(sessionId).view.sides.filter((one) => one.full && one.parentSessionId === sessionId)
}

/** The chat in this tab, if it is one like any other. */
export function useChatOf(sessionId: string, tab: BenchTab): Session | undefined {
  const { sides } = usePlace(sessionId).view
  return tab.kind === "chat" ? sides.find((one) => one.full && one.id === tab.sessionId) : undefined
}

/** The session, or that chat in it whose agent wants something done in this tab. */
export function useAskedIn(session: Session, tabId: string): Session | undefined {
  return [session, ...useChatsIn(session.id)].find(
    ({ takeover }) => takeover !== undefined && tabOfTakeover(takeover) === tabId,
  )
}
