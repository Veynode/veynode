import { chatTabId } from "@veynode/protocol"
import { useStackState } from "@veynode/navigation/react"
import { useEffect, useRef } from "react"

import { nodes, usePlace } from "../../../data/node"
import { useOfSession } from "../../../data/use-session"
import { isBench } from "../../../navigation"
import { tell } from "../../../shell/tell"
import { useChatsIn } from "../use-chats-in"

/** An address may lead to a chat whose tab was closed: a notification does, or the search. Then it has its tab again. */
export function useReopenedChat(sessionId: string): void {
  const { stack, search } = useStackState()
  const page = stack.find(isBench)
  const named = page?.params.sessionId === sessionId ? new URLSearchParams(search).get("tab") : null
  const chat = useChatsIn(sessionId).find(({ id }) => chatTabId(id) === named)?.id
  const isOnline = usePlace(sessionId).view.status === "online"
  const isThere = useOfSession(sessionId, ({ loaded, state }) =>
    loaded ? state.bench.tabs.some(({ id }) => id === named) : undefined,
  )
  /** The person may close it while the address still names it. */
  const was = useRef<string>(undefined)
  useEffect(() => {
    if (named === null) was.current = undefined
    if (chat === undefined || !isOnline || isThere === undefined || was.current === chat) return
    was.current = chat
    if (!isThere) nodes.of(sessionId).node.request("bench/open", { sessionId, kind: "chat", chat }).catch(tell)
  }, [named, chat, isOnline, isThere, sessionId])
}
