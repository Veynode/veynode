import { chatTabId } from "@veynode/protocol"
import { useMode, useStackState } from "@veynode/navigation/react"
import { useMediaQuery } from "@veynode/ui"
import { getDefaultStore, useAtomValue } from "jotai"
import { useCallback, useEffect } from "react"

import { nodes, useAnySession } from "../../data/node"
import { isBench, isSession, sessionPages, useAppNavigator } from "../../navigation"
import type { Row } from "../../data/row-of"
import { orElse, savedAtom } from "../../shell/use-saved"

/** Whether it was open last. Each window has its own, and a new one begins as the last. */
const benchOpenAtom = savedAtom("bench-open", orElse<boolean>(false))

/** From here on the bench has room beside the chat, with the sidebar open. In less it would cover the chat. */
const ROOM = "(min-width: 1024px)"

const useRoom = () => useMediaQuery(ROOM)

/** The session whose page is open. Not while a computer's screen is over it. */
export function useOpenSession(): string | undefined {
  const page = useStackState().stack.findLast(({ route }) => route.slot === "main")
  return page && isSession(page) ? page.params.sessionId : undefined
}

type Linked = Pick<Row, "id" | "onlyTabs" | "speaks" | "parentSessionId" | "full">

/** It has no chat and no terminal of its own: where there is room for it, its bench is the page. */
const hasOnlyTabs = (session: string | Linked) =>
  typeof session === "string"
    ? nodes.of(session).view.sessions.some(({ id, onlyTabs }) => id === session && onlyTabs !== undefined)
    : session.onlyTabs !== undefined

/** Where another chat of a session is to be seen: that itself, or the one that a row speaks for. */
function chatTabOf(session: string | Linked): [sessionId: string, tab?: string] {
  const one = typeof session === "string" ? nodes.view().sessions.find(({ id }) => id === session) : session
  if (one?.speaks !== undefined) return [one.id, chatTabId(one.speaks)]
  if (one?.full && one.parentSessionId !== undefined) return [one.parentSessionId, chatTabId(one.id)]
  return [typeof session === "string" ? session : session.id]
}

/**
 * The address of a session. The bench stays as it is from one to the next: open, or closed. What is drawn gives the
 * session itself: its address is another one once an empty session has a chat.
 */
export function useSessionLink(): (session: string | Linked) => string {
  const navigator = useAppNavigator()
  const room = useRoom()
  const { stack } = useStackState()
  const wide = useMode() === "split"
  const from = useOpenSession()
  // Its bench is always open, which says nothing of the next one.
  const isFromTabs = useAnySession(from ?? "")?.onlyTabs !== undefined
  // On a phone it is the same function whatever is open: with another one the whole list is drawn again.
  const inSession = from !== undefined && room && !isFromTabs
  const benchOpen = room && stack.some(isBench)
  return useCallback(
    (session) => {
      // Read when it is needed: a list of chats is not drawn again each time the bench opens or closes.
      const [of, tab] = chatTabOf(session)
      if (tab !== undefined) return navigator.href(sessionPages.bench, { sessionId: of }, { tab })
      const open = hasOnlyTabs(session) ? wide : room && (inSession ? benchOpen : getDefaultStore().get(benchOpenAtom))
      return navigator.href(open ? sessionPages.bench : sessionPages.session, {
        sessionId: typeof session === "string" ? session : session.id,
      })
    },
    [navigator, room, wide, inSession, benchOpen],
  )
}

/** Whether a session that is opened from a page without a bench comes with one. */
export function useBenchComes(): boolean {
  const open = useAtomValue(benchOpenAtom)
  return useRoom() && open
}

/** Goes up from the page of a session that leaves the list, if it is open. */
export function useLeaveSession(): (sessionId: string) => void {
  const navigator = useAppNavigator()
  return (sessionId) => {
    const page = navigator.getState().stack.find((entry) => isSession(entry) && entry.params.sessionId === sessionId)
    if (page) navigator.up({ from: page })
  }
}

/**
 * Keeps whether the bench is open, for the next session that is opened from a page without one. Undefined from a page
 * that is only being prepared: what is open beside the one before it says nothing.
 */
export function useKeepBench(open: boolean | undefined): void {
  const room = useRoom()
  useEffect(() => {
    if (room && open !== undefined) getDefaultStore().set(benchOpenAtom, open)
  }, [room, open])
}
