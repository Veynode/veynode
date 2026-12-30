import { MORE_CHATS_SINCE, type Params, type Session, TAB_CHATS_SINCE } from "@veynode/protocol"

import { usePlace } from "../../data/node"
import { useOfSession } from "../../data/use-session"
import type { AddChat } from "./use-add-chat"
import { useChatsIn } from "./use-chats-in"

/** What a blank tab beside a chat has of more chats. `closed`: those whose tab was closed, the last used first. */
export type MoreChats = AddChat & { closed: Session[]; open: (chat: string) => void }

type What = { kind: "chat"; agent: string } | { kind: "chat"; chat: string }

/** Chats in tabs, for a session that has one or is of tabs. Undefined where there can be none. */
export function useMoreChats(
  { id: sessionId, agent, onlyTabs, run, parentSessionId, settingUp }: Session,
  opening: Params<"bench/open"> | undefined,
  onOpen: (sessionId: string, what: What) => void,
): MoreChats | undefined {
  const { agents, protocol } = usePlace(sessionId).view
  const chats = useChatsIn(sessionId)
  const tabs = useOfSession(sessionId, ({ state }) => state.bench.tabs)
  const holds = agent !== undefined ? protocol >= MORE_CHATS_SINCE : onlyTabs && protocol >= TAB_CHATS_SINCE
  if (!holds || run || parentSessionId !== undefined || settingUp) return undefined
  const adding = opening?.kind === "chat" && opening.sessionId === sessionId ? opening.agent : undefined
  return {
    agents,
    adding,
    add: (id) => adding === undefined && onOpen(sessionId, { kind: "chat", agent: id }),
    closed: chats
      .filter(({ id, title }) => title !== "" && !tabs.some((tab) => tab.kind === "chat" && tab.sessionId === id))
      .toSorted((a, b) => b.updatedAt - a.updatedAt),
    open: (chat) => onOpen(sessionId, { kind: "chat", chat }),
  }
}
