import type { SessionState } from "@veynode/protocol"
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"

import { Disconnected } from "./link"
import { ALONE, type NodeStore, readSessionsWith, usePlace } from "./node"
import type { Place } from "./nodes"
import { OpenSessions } from "./open-sessions"
import { notLoaded, type SessionView, UNSEEN_MS } from "./session-view"

/** A session for the pages that show one. Whoever imports this brings what reads it. */
readSessionsWith(OpenSessions)

const REFUSED_STATE: SessionState = { ...notLoaded.state, starting: false }

/** All of it, which changes many times a second while an answer is written. */
export function useSession(sessionId: string, seen = true): SessionView {
  return useSessionOn(usePlace(sessionId).node, sessionId, itself, seen)
}
/** One thing of it: draws only when that is another. What is picked is in the view as it is, not made from it. */
export function useOfSession<T>(sessionId: string, pick: (view: SessionView) => T): T {
  return useSessionOn(usePlace(sessionId).node, sessionId, pick)
}

const itself = (view: SessionView) => view
const stateOf = (view: SessionView) => view.state

/** Without an id there is none yet. */
function useSessionOn<T>(
  there: NodeStore,
  sessionId: string | undefined,
  pick: (view: SessionView) => T,
  seen = true,
): T {
  const isSeen = useRef(seen)
  useLayoutEffect(() => {
    isSeen.current = seen
  }, [seen])
  const subscribe = useCallback(
    (listener: () => void) => {
      if (sessionId === undefined) return () => {}
      let later: ReturnType<typeof setTimeout> | undefined
      const leave = there.subscribeSession(sessionId, () => {
        if (isSeen.current) return listener()
        later ??= setTimeout(() => {
          later = undefined
          listener()
        }, UNSEEN_MS)
      })
      return () => {
        clearTimeout(later)
        leave()
      }
    },
    [there, sessionId],
  )
  return useSyncExternalStore(
    subscribe,
    () => pick(sessionId === undefined ? notLoaded : there.session(sessionId)),
    () => pick(notLoaded),
  )
}

/**
 * The session that is about to be started there, its id once it has one, with this agent in this folder. `refusal`: why
 * there is none, such as a folder that is gone.
 */
/** `folders`: the same ones as long as they are the same. */
export function useDraft(
  { node: there, view }: Place,
  agent: string | undefined,
  cwd: string | undefined,
  folders = ALONE,
) {
  const online = view.status === "online"
  const [draft, setDraft] = useState<string>()
  const [refusal, setRefusal] = useState<Error>()
  useEffect(() => {
    if (!online || agent === undefined) return
    let current = true
    there.draft(agent, cwd, folders).then(
      (id) => current && setDraft(id),
      // When the connection went, the next one makes another.
      (error: Error) => current && !(error instanceof Disconnected) && setRefusal(error),
    )
    return () => {
      current = false
      setDraft(undefined)
      setRefusal(undefined)
    }
  }, [there, online, agent, cwd, folders])
  const state = useSessionOn(there, draft, stateOf)
  return { id: draft, state: refusal ? REFUSED_STATE : state, refusal }
}
