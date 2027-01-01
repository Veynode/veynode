import { AppsContext } from "@veynode/chat"
import { AppHost, appKey, type ChatApp, lastApp, type Timeline } from "@veynode/chat/log"
import { usePage } from "@veynode/navigation/react"
import { atom, useAtomValue } from "jotai"
import { createContext, use, useEffect, useState, useSyncExternalStore } from "react"

import { useAnySession, usePlace } from "../../../data/node"
import type { SessionView } from "../../../data/session-view"
import { useOfSession } from "../../../data/use-session"
import { savedAtom, strings } from "../../../shell/use-saved"
import { useBenchTabs } from "../use-tabs"
import { useLasting } from "./use-without-repeats"

type AppInTalk = { app: ChatApp; host: AppHost; height: number | undefined }

/** The App that runs in the conversation itself. The others have only their cards. */
export const AppInTalkContext = createContext<AppInTalk | undefined>(undefined)

/** Far more than there are chats somebody still opens. */
const MOST_CLOSED = 200
const closedAppsAtom = savedAtom("closed-apps", strings, true)
/** The person does not want this App in the conversation any more: it has only its card, from now on. */
export const closeInTalkAtom = atom(null, (get, set, appId: string) =>
  set(closedAppsAtom, [...get(closedAppsAtom).filter((id) => id !== appId), appId].slice(-MOST_CLOSED)),
)

/**
 * It is the last one that the agent brought, unless it is seen beside the chat, was closed, or is not for a place as small
 * as this. Without a timeline the chat is not read yet.
 */
export function useAppInTalk(sessionId: string, timeline: Timeline | undefined): AppInTalk | undefined {
  const { apps } = usePlace(sessionId).node
  // A side chat draws no Apps.
  const draws = use(AppsContext) !== null
  const beside = useAnySession(sessionId)?.parentSessionId ?? sessionId
  // A page that is still built out of sight has no time for it.
  const { active } = usePage()
  const [seen, setSeen] = useState(active)
  if (active && !seen) setSeen(true)
  const last = draws && timeline ? lastApp(timeline, (id) => apps.running(sessionId, id) !== undefined) : undefined
  // It may be in what the page has not read, or has let go of: then the one that runs goes on.
  const isKnown = last !== undefined || (timeline !== undefined && !timeline.earlier)
  const height = useSyncExternalStore(
    apps.subscribe,
    () => last && apps.height(sessionId, last.id),
    () => undefined,
  )
  const isClosed = useAtomValue(closedAppsAtom).includes(last?.id ?? "")
  // One that goes on by itself, such as a simulator, floats over the talk while the agent uses it. It is in the talk only
  // where the agent brought it for the person, and that is known at the end of the turn.
  const isLasting = useLasting(sessionId).has(last ? appKey(last.server, last.call?.tool ?? "") : "")
  const hasTab = useOfSession(beside, ({ state }) =>
    state.bench.tabs.some((tab) => tab.kind === "app" && tab.appId === last?.id),
  )
  const isOnlyCard = isLasting && (hasTab || timeline?.running === true)
  const app = height === null || isClosed || isOnlyCard ? undefined : last
  useEffect(() => {
    if (draws && isKnown) apps.setInTalk(sessionId, app?.id)
  }, [apps, draws, isKnown, sessionId, app?.id])
  const { panes } = useBenchTabs(beside)
  const isBeside = useLeaving(panes.some(({ front }) => front?.kind === "app" && front.appId === app?.id))
  if (!app || !seen || isBeside) return undefined
  return { app, host: apps.host(AppHost, sessionId, app), height: height ?? undefined }
}

/**
 * Whether the agent has brought an App that is not drawn yet, or its tool is done: it runs also in a chat that is covered,
 * for the agent may use it.
 */
export function bringsAnotherApp(drawn: SessionView, now: SessionView): boolean {
  const [before, after] = [lastApp(drawn.timeline), lastApp(now.timeline)]
  return before?.id !== after?.id || (before?.result === undefined) !== (after?.result === undefined)
}

/** The bench slides away. Until then the App is in it, and would be gone from there. */
const LEAVES_MS = 450

/** True a while longer than what it is given. */
export function useLeaving(is: boolean): boolean {
  const [was, setWas] = useState(is)
  if (is && !was) setWas(true)
  useEffect(() => {
    if (is || !was) return
    const timer = setTimeout(() => setWas(false), LEAVES_MS)
    return () => clearTimeout(timer)
  }, [is, was])
  return is || was
}
