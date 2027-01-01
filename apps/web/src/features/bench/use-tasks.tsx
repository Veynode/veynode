import type { GoalAction, PlaceInRow, Task, Terminals } from "@veynode/chat"
import { SUBAGENT_TABS_SINCE, TASK_DETAILS_SINCE } from "@veynode/protocol"
import { atom } from "jotai"
import { useCallback, useMemo } from "react"

import { sameList } from "../../data/by-frame"
import { useAnySession, useOfNodes, usePlace } from "../../data/node"
import { useOfSession } from "../../data/use-session"
import { sessionPages, useAppNavigator } from "../../navigation"
import { AgentIcon } from "../../shell/AgentIcon"
import { tell } from "../../shell/tell"
import { useBringTab, useOpenTab } from "./use-tabs"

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

/** Opens all of a task, or of an agent of a workflow. Undefined while the computer of the chat cannot say more. */
export function useOpenTask(sessionId: string) {
  const { view, isHere } = usePlace(sessionId)
  const navigator = useAppNavigator()
  const openTab = useOpenTab(sessionId)
  const hasWeb = view.webEngines !== undefined
  const open = useCallback(
    (id: string, agent?: number) => {
      // Of a server there is nothing to say but where it is: it opens.
      const port = /^port:\d+:(\d+)$/.exec(id)?.[1]
      if (port) {
        const url = `http://localhost:${port}`
        if (hasWeb) openTab({ kind: "web", url })
        // On another device `localhost` is that device.
        else if (isHere) window.open(url, "_blank", "noreferrer")
        return
      }
      // Two quick taps open one.
      if (navigator.getState().overlays.some((overlay) => overlay.id === "task-detail")) return
      navigator.openOverlay("task-detail", { param: `${sessionId}:${agent ?? ""}:${id}` })
    },
    [navigator, sessionId, openTab, hasWeb, isHere],
  )
  return view.status === "online" && view.protocol >= TASK_DETAILS_SINCE ? open : undefined
}

/**
 * Opens the tab of a subagent, or of an agent of a workflow (`agent`: its number). That of a chat beside another is in
 * the bench of its session. Undefined while the computer of the chat has none to show.
 */
export function useOpenSubagent(sessionId: string) {
  const { view } = usePlace(sessionId)
  const host = useAnySession(sessionId)?.parentSessionId
  const openTab = useOpenTab(host ?? sessionId)
  const open = useCallback(
    (call: string, title: string, agent?: number) =>
      openTab({ kind: "subagent", call, agent, title, chat: host === undefined ? undefined : sessionId }),
    [openTab, host, sessionId],
  )
  return view.status === "online" && view.protocol >= SUBAGENT_TABS_SINCE ? open : undefined
}

/** The terminals that the agent of a chat has of its own, and the way to their tabs: as of `useOpenSubagent`. */
export function useAgentTerminals(sessionId: string): Terminals {
  const beside = useAnySession(sessionId)?.parentSessionId ?? sessionId
  const bring = useBringTab(beside)
  const { tabs } = useOfSession(beside, (view) => view.state.bench)
  // The compiler keeps the list as it is until there is another tab, and with it the lines of the talk.
  const ids = tabs
    .filter((tab) => tab.kind === "far_terminal" || (tab.kind === "terminal" && tab.runs))
    .map(idOf)
    .join()
  return useMemo(() => ({ ids: ids.split(","), open: (tab) => bring()(tab) }), [ids, bring])
}
const idOf = ({ id }: { id: string }) => id

/** The chats that the agent of this one began and that are at work, as tasks beside its own. */
export function useTaskChats(sessionId: string): Task[] {
  const { node: there, view } = usePlace(sessionId)
  const navigator = useAppNavigator()
  const { status } = view
  const chats = useOfNodes(
    () =>
      there
        .view()
        .sessions.filter((chat) => chat.startedBy === sessionId && (chat.status !== "idle" || chat.background))
        .toSorted((a, b) => a.createdAt - b.createdAt),
    sameList,
  )
  return useMemo(
    () =>
      chats.map(({ id, title, agent, status: now }) => ({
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
    [chats, status, there, navigator],
  )
}
