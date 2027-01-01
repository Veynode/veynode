import { AppHost, appKey, type ChatApp, type Timeline } from "@veynode/chat/log"
import { AppsContext } from "@veynode/chat"
import { useMode, usePage, useOfStack } from "@veynode/navigation/react"
import type { BenchTab } from "@veynode/protocol"
import { atom, useAtom, useSetAtom } from "jotai"
import { use, useEffect, useLayoutEffect, useState } from "react"

import { usePlace } from "../../../data/node"
import { useOfSession } from "../../../data/use-session"
import { isBench } from "../../../navigation"
import { useBenchTabs } from "../use-tabs"
import { useLeaving } from "./app-in-talk"
import { useAtWork } from "./use-at-work"
import { useLasting } from "./use-without-repeats"
import { canWatch, type WatchedTab } from "./watched"

/** What is in the window: a picture of a page or a screen, or an App that runs in it. */
export type Floated = { kind: "picture"; tab: WatchedTab } | { kind: "app"; tab: BenchTab; app: ChatApp; host: AppHost }

/** Why the window goes: its tab is seen, it was pushed over the edge, or nobody needs it any more. */
export type Leaves = "opened" | "edge" | "done"

/** The tab whose content the person sees in the window over the talk, or at the edge, by session. */
export const floatingAtom = atom<Partial<Record<string, string>>>({})
/** What the person did with the window, by session: until the agent's turn is over. */
const putAwayAtom = atom<Partial<Record<string, "closed" | "edge">>>({})

/** Brings the window back that the person has closed. Undefined where they have not. */
export function useBringBack(sessionId: string): (() => void) | undefined {
  const [away, setAway] = useAtom(putAwayAtom)
  if (away[sessionId] !== "closed") return undefined
  return () => setAway((all) => ({ ...all, [sessionId]: undefined }))
}

/** Whether the bench is open beside the talk and has this tab: it is looked at there, also while another is in front. */
export function useIsInBench(sessionId: string, tabId: string | undefined): boolean {
  const wide = useMode() !== "stack"
  const isOpen = useOfStack(({ stack }) => stack.some(isBench))
  const isThere = useOfSession(sessionId, ({ state }) => state.bench.tabs.some(({ id }) => id === tabId))
  return wide && isThere && isOpen
}

/** How long the last picture stays once the agent is done. */
const STAYS_MS = 4000

/**
 * What the agent uses now, for the window over the talk: one thing at a time, and nothing while its tab is seen, or is
 * in the bench that is open. An App
 * is there only if it goes on by itself, such as a simulator: a chart belongs to its answer.
 */
export function useFloating(sessionId: string, timeline: Timeline | undefined) {
  const { view, node } = usePlace(sessionId)
  const { apps } = node
  const { active } = usePage()
  const atWork = useAtWork(sessionId)
  const lasting = useLasting(sessionId)
  // A side chat draws no Apps.
  const draws = use(AppsContext) !== null
  const app = atWork?.kind === "app" && draws ? appIn(timeline, atWork.appId) : undefined
  const isApp = app !== undefined && lasting.has(appKey(app.server, app.call?.tool ?? ""))
  const now = atWork && (isApp || canWatch(atWork, view.protocol)) ? atWork : undefined

  const [last, setLast] = useState<{ tab: BenchTab; app?: ChatApp | undefined }>()
  // Its title and the App's result change meanwhile.
  if (now && (last?.tab !== now || last.app !== app)) setLast({ tab: now, app })
  const isOver = now === undefined

  const [allAway, setAway] = useAtom(putAwayAtom)
  const away = allAway[sessionId]
  const isTurnOver = useOfSession(sessionId, ({ loaded, state }) => loaded && !state.atWork)
  const put = (how: "closed" | "edge" | undefined) => setAway((all) => ({ ...all, [sessionId]: how }))
  useEffect(() => {
    if (!isOver) return
    // What was put away does not come back to say goodbye.
    const timer = setTimeout(
      () => {
        setLast(undefined)
        if (isTurnOver) setAway((all) => (all[sessionId] ? { ...all, [sessionId]: undefined } : all))
      },
      away ? 0 : STAYS_MS,
    )
    return () => clearTimeout(timer)
  }, [isOver, isTurnOver, away, sessionId, setAway])

  const { panes } = useBenchTabs(sessionId)
  const isInBench = useIsInBench(sessionId, last?.tab.id)
  // A phone shows one page: there it is only the one in front.
  const isBeside = useLeaving(panes.some(({ front }) => front !== undefined && front.id === last?.tab.id) || isInBench)
  // A page that is still built out of sight has no time for it.
  const [seen, setSeen] = useState(active)
  if (active && !seen) setSeen(true)
  const shown = last && seen && !isBeside && away !== "closed" ? last : undefined
  // Also while its tab is seen: it is the same one that goes there.
  const floatedApp = seen && away !== "closed" ? last?.app?.id : undefined
  useEffect(() => {
    apps.setFloating(sessionId, floatedApp)
    return () => apps.setFloating(sessionId, undefined)
  }, [apps, sessionId, floatedApp])
  const setFloating = useSetAtom(floatingAtom)
  const tabId = shown?.tab.id
  // Before the browser paints: the line over the composer says the same.
  useLayoutEffect(() => {
    setFloating((all) => (all[sessionId] === tabId ? all : { ...all, [sessionId]: tabId }))
  }, [sessionId, tabId, setFloating])

  let what: Floated | undefined
  if (shown?.app) what = { kind: "app", tab: shown.tab, app: shown.app, host: apps.host(AppHost, sessionId, shown.app) }
  else if (shown) what = { kind: "picture", tab: shown.tab as WatchedTab }
  const leaves: Leaves = isBeside ? "opened" : away === "edge" ? "edge" : "done"
  return { what, isUsed: !isOver, isAtEdge: away === "edge", leaves, put }
}

function appIn(timeline: Timeline | undefined, appId: string): ChatApp | undefined {
  const item = timeline?.items.findLast((one) => one.kind === "tool" && one.app?.id === appId)
  return item?.kind === "tool" ? item.app : undefined
}
