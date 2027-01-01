import type { SessionState } from "@veynode/protocol"
import { useCallback, useEffect, useState, useSyncExternalStore } from "react"

import { Disconnected } from "./link"
import { ALONE, type NodeStore, readSessionsWith, usePlace } from "./node"
import type { Place } from "./nodes"
import { OpenSessions } from "./open-sessions"
import { notLoaded, type SessionView } from "./session-view"

/** A session for the pages that show one. Whoever imports this brings what reads it. */
readSessionsWith(OpenSessions)

const REFUSED_STATE: SessionState = { ...notLoaded.state, starting: false }

/** All of it, which changes many times a second while an answer is written. */
export function useSession(sessionId: string): SessionView {
  return useSessionOn(usePlace(sessionId).node, sessionId, itself)
}
/**
 * The same for a page that others come over. While it `rests` it stays as it is, once its log is here, and then has all
 * that it missed in one draw. `cannotWait`: what has come since is needed also where nobody sees it.
 */
export function useSessionAtRest(
  sessionId: string,
  rests: boolean,
  cannotWait: (drawn: SessionView, now: SessionView) => boolean = never,
): SessionView {
  const { node } = usePlace(sessionId)
  const [drawn] = useState(() => new Drawn())
  return useSessionOn(node, sessionId, (now) => drawn.next(sessionId, now, rests, cannotWait))
}
const never = () => false

/** What a page shows of a session, which may be older than what there is. */
export class Drawn {
  #sessionId: string | undefined
  #view = notLoaded

  next(
    sessionId: string,
    now: SessionView,
    rests: boolean,
    cannotWait: (drawn: SessionView, now: SessionView) => boolean,
  ): SessionView {
    const waits = rests && this.#sessionId === sessionId && this.#view.loaded
    if (waits && (this.#view === now || !cannotWait(this.#view, now))) return this.#view
    this.#sessionId = sessionId
    this.#view = now
    return now
  }
}
/** One thing of it: draws only when that is another. What is picked is in the view as it is, not made from it. */
export function useOfSession<T>(sessionId: string, pick: (view: SessionView) => T): T {
  return useSessionOn(usePlace(sessionId).node, sessionId, pick)
}

const itself = (view: SessionView) => view
const stateOf = (view: SessionView) => view.state

/** Without an id there is none yet. */
function useSessionOn<T>(there: NodeStore, sessionId: string | undefined, pick: (view: SessionView) => T): T {
  const subscribe = useCallback(
    (listener: () => void) => {
      if (sessionId === undefined) return () => {}
      return there.subscribeSession(sessionId, listener)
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
