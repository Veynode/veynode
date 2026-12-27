import type { GoalAction, PlaceInRow, Task } from "@veynode/chat"
import { atom } from "jotai"
import { useCallback, useMemo } from "react"

import { usePlace } from "../../data/node"
import { sessionPages, useAppNavigator } from "../../navigation"
import { AgentIcon } from "../../shell/AgentIcon"
import { tell } from "../../shell/tell"

/** An item in the talk of a session, by its id, or a `place` in its row: see `MessageList`. */
export type ShownItem = { sessionId: string; id: string; place?: PlaceInRow | undefined }

/** What a tab leads to in the talk of its session. Another object each time. */
export const shownItemAtom = atom<ShownItem | undefined>(undefined)

/** What the person can do with the background tasks of a session. Nothing, while its computer is away. */
export function useTaskActions(sessionId: string) {
  const { node: there, view } = usePlace(sessionId)
  const onStop = useCallback(
    (taskId: string) => there.request("session/stop_task", { sessionId, taskId }).then(() => {}, tell),
    [there, sessionId],
  )
  const onSee = useCallback(
    // Lost with the connection, it is said again with the next one.
    () => void there.request("session/see_tasks", { sessionId }).catch(() => {}),
    [there, sessionId],
  )
  const onGoal = useCallback(
    (action: GoalAction) => there.request("session/goal", { sessionId, action }).then(() => {}, tell),
    [there, sessionId],
  )
  return view.status === "online" ? { onStop, onSee, onGoal } : {}
}

/** The chats that the agent of this one began and that are at work, as tasks beside its own. */
export function useTaskChats(sessionId: string): Task[] {
  const { node: there, view } = usePlace(sessionId)
  const navigator = useAppNavigator()
  const { sessions, status } = view
  return useMemo(
    () =>
      sessions
        .filter((chat) => chat.startedBy === sessionId && (chat.status !== "idle" || chat.background))
        .toSorted((a, b) => a.createdAt - b.createdAt)
        .map(({ id, title, agent, status: now }) => ({
          ...{ id, title, kind: "agent" as const, canStop: true },
          chat: {
            icon: <AgentIcon agent={agent} />,
            waits: now === "waiting",
            onOpen: () => navigator.to(sessionPages.session, { sessionId: id }),
            onStop:
              status === "online" && now !== "idle"
                ? () => there.request("session/cancel", { sessionId: id, stay: true }).then(() => {}, tell)
                : undefined,
          },
        })),
    [sessions, sessionId, status, there, navigator],
  )
}
