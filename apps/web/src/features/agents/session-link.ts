import { chatTabId } from "@veynode/protocol"
import { useMode, useOfStack } from "@veynode/navigation/react"
import { useMediaQuery } from "@veynode/ui"
import { getDefaultStore, useAtomValue } from "jotai"
import { useCallback, useEffect } from "react"

import { nodes } from "../../data/node"
import { isSession, sessionPages, useAppNavigator } from "../../navigation"
import type { Row } from "../../data/row-of"
import { savedAtom, strings } from "../../shell/use-saved"

/** Sessions whose bench was left open on a wide screen. */
const benchOpenAtom = savedAtom("bench-open", strings)

/** From here on the bench has room beside the chat, with the sidebar open. In less it would cover the chat. */
const ROOM = "(min-width: 1024px)"

const useRoom = () => useMediaQuery(ROOM)

/** The session whose page is open. Not while a computer's screen is over it. */
export function useOpenSession(): string | undefined {
  const page = useOfStack(({ stack }) => stack.findLast(({ route }) => route.slot === "main"))
  return page && isSession(page) ? page.params.sessionId : undefined
}

type Linked = Pick<Row, "id" | "onlyTabs" | "speaks" | "parentSessionId" | "full">

/** It has no chat and no terminal of its own: where there is room for it, its bench is the page. */
const hasOnlyTabs = (session: string | Linked) =>
  typeof session === "string"
    ? nodes
        .of(session)
        .node.view()
        .sessions.some(({ id, onlyTabs }) => id === session && onlyTabs !== undefined)
    : session.onlyTabs !== undefined

/** Where another chat of a session is to be seen: that itself, or the one that a row speaks for. */
function chatTabOf(session: string | Linked): [sessionId: string, tab?: string] {
  const one = typeof session === "string" ? nodes.view().sessions.find(({ id }) => id === session) : session
  if (one?.speaks !== undefined) return [one.id, chatTabId(one.speaks)]
  if (one?.full && one.parentSessionId !== undefined) return [one.parentSessionId, chatTabId(one.id)]
  return [typeof session === "string" ? session : session.id]
}

/** Open the destination session with its own bench state when there is room. */
export function useSessionLink(): (session: string | Linked) => string {
  const navigator = useAppNavigator()
  const room = useRoom()
  const wide = useMode() === "split"
  const opened = useAtomValue(benchOpenAtom)
  return useCallback(
    (session) => {
      const [sessionId, tab] = chatTabOf(session)
      if (tab !== undefined) return navigator.href(sessionPages.bench, { sessionId }, { tab })
      const open = hasOnlyTabs(session) ? wide : room && opened.includes(sessionId)
      return navigator.href(open ? sessionPages.bench : sessionPages.session, { sessionId })
    },
    [navigator, room, wide, opened],
  )
}

/** Goes up from the page of a session that leaves the list, if it is open. */
export function useLeaveSession(): (sessionId: string) => void {
  const navigator = useAppNavigator()
  return (sessionId) => {
    const page = navigator.getState().stack.find((entry) => isSession(entry) && entry.params.sessionId === sessionId)
    if (page) navigator.up({ from: page })
  }
}

/** Only the active session on a wide screen can change its preference. */
export function useKeepBench(sessionId: string, open: boolean | undefined): void {
  const room = useRoom()
  useEffect(() => {
    if (!room || open === undefined) return
    const store = getDefaultStore()
    const opened = store.get(benchOpenAtom)
    if (opened.includes(sessionId) === open) return
    store.set(benchOpenAtom, open ? [...opened, sessionId] : opened.filter((id) => id !== sessionId))
  }, [room, sessionId, open])
}
