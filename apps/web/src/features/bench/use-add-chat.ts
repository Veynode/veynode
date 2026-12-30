import { useMutation } from "@tanstack/react-query"
import { type Agent, EMPTY_SESSIONS_SINCE, type Session, TAB_CHATS_SINCE } from "@veynode/protocol"
import { useMode } from "@veynode/navigation/react"

import { usePlace } from "../../data/node"
import { nodeMutation } from "../../data/queries"
import { isBench, sessionPages, useAppNavigator } from "../../navigation"
import { arrange, moveBelow } from "./split"
import { keepSplit } from "./use-split"

export type AddChat = {
  agents: Agent[]
  /** The one that is on its way. */
  adding: string | undefined
  add: (agent: string) => void
}

/**
 * Adds a chat to a terminal. It takes the main place, and the tabs go beside it, or under it when they are terminals,
 * whose lines need the width. Undefined where no chat can be added, and for a session of tabs, whose chats are tabs.
 */
export function useAddChat({ id: sessionId, agent, onlyTabs, signsInTo, installs }: Session): AddChat | undefined {
  const navigator = useAppNavigator()
  const phone = useMode() === "stack"
  const { node, view } = usePlace(sessionId)
  const { mutate, isPending, variables } = useMutation({
    ...nodeMutation("session/agent", node),
    onSuccess: () => {
      const { tabs } = node.session(sessionId).state.bench
      const ids = tabs.map(({ id }) => id)
      if (tabs.length > 0 && tabs.every(({ kind }) => kind === "terminal"))
        keepSplit(sessionId, ids.reduce(moveBelow, arrange(undefined, ids, undefined)))
      // The chat is under it, and without tabs there is nothing else to see.
      const { stack, search } = navigator.getState()
      const bench = stack.find((page) => isBench(page) && page.params.sessionId === sessionId)
      if (!bench) return
      if (phone || tabs.length === 0) return void navigator.up({ from: bench })
      // The blank one is gone in which the agent was chosen: the one that was in front before comes back.
      const front = new URLSearchParams(search).get("tab")
      if (front !== null && !ids.includes(front)) navigator.to(sessionPages.bench, { sessionId }, { replace: true })
    },
  })
  const { agents, protocol } = view
  if (agent !== undefined || signsInTo !== undefined || installs) return undefined
  if (protocol < EMPTY_SESSIONS_SINCE || agents.length === 0) return undefined
  // An older computer makes such a session the chat.
  if (onlyTabs && protocol >= TAB_CHATS_SINCE) return undefined
  return {
    agents,
    adding: isPending ? variables.agent : undefined,
    add: (id) => isPending || mutate({ sessionId, agent: id }),
  }
}
