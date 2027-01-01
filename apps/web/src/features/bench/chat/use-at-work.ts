import { useMode, usePage, useOfStack } from "@veynode/navigation/react"
import type { BenchTab } from "@veynode/protocol"
import { atom, useSetAtom } from "jotai"
import { useEffect, useEffectEvent, useMemo, useRef } from "react"

import { nodes, usePlace } from "../../../data/node"
import { useOfSession } from "../../../data/use-session"
import { type Place, showsDesktop } from "../../../data/nodes"
import { isBench, useAppNavigator } from "../../../navigation"
import { useBringTab, useOpenTab } from "../use-tabs"
import { closeInTalkAtom } from "./app-in-talk"
import { cameUp, mayComeUp } from "./coming-up"

/** The screens that agents have used, by session and tab: who looks at one only watches until they say otherwise. */
export const watchedAtom = atom<string[]>([])
export const watchedKey = (sessionId: string, tabId: string) => `${sessionId}/${tabId}`

/** Whoever sits at a computer sees its screen anyway. */
function isToWatch(tab: BenchTab, place: Place): boolean {
  if (tab.kind !== "desktop" && tab.kind !== "screen") return true
  const its = tab.kind === "desktop" ? place : nodes.of(tab.of)
  return (tab.kind === "desktop" || its.node.has(tab.of)) && !its.isHere && showsDesktop(its)
}

const SCREEN_OF = "screen-"

/**
 * The tab with what the agent uses now, if there is something to watch in it. A screen has none until the person opens
 * it: this is what that one will be.
 */
export function useAtWork(sessionId: string): BenchTab | undefined {
  const place = usePlace(sessionId)
  const id = useOfSession(sessionId, ({ loaded, state }) => (loaded ? (state.atWork ?? undefined) : undefined))
  const kept = useOfSession(sessionId, ({ state }) => state.bench.tabs.find((one) => one.id === id))
  const of = id?.startsWith(SCREEN_OF) ? id.slice(SCREEN_OF.length) : undefined
  const name = of === undefined ? undefined : nodes.of(of).name
  // The same one from one drawing to the next: it is compared.
  const tab = useMemo((): BenchTab | undefined => {
    if (kept) return kept
    if (id === "desktop") return { id, kind: "desktop" }
    return id !== undefined && of !== undefined ? { id, kind: "screen", of, name: name! } : undefined
  }, [kept, id, of, name])
  return tab && isToWatch(tab, place) ? tab : undefined
}

/** Goes to the tab of what the agent uses, and opens it first if it has none. */
export function useOpenAtWork(sessionId: string): (tab: BenchTab) => void {
  const bringTab = useBringTab(sessionId)
  const openTab = useOpenTab(sessionId)
  const tabs = useOfSession(sessionId, ({ state }) => state.bench.tabs)
  return (tab) => {
    if (tabs.some(({ id }) => id === tab.id)) bringTab()(tab.id)
    else if (tab.kind === "desktop") openTab({ kind: "desktop" })
    else if (tab.kind === "screen") openTab({ kind: "screen", of: tab.of, name: tab.name })
  }
}

/**
 * Where the bench is open, it comes to the front there as the agent begins with it, if it is in nobody's way. Where it
 * is not, a window over the talk shows it: see floating.ts.
 */
export function useAtWorkBeside(sessionId: string) {
  const { active } = usePage()
  const wide = useMode() !== "stack"
  const navigator = useAppNavigator()
  const bringTab = useBringTab(sessionId, true)
  const tabs = useOfSession(sessionId, ({ state }) => state.bench.tabs)
  const tab = useAtWork(sessionId)
  const watch = useSetAtom(watchedAtom)
  const closeInTalk = useSetAtom(closeInTalkAtom)
  /** Apps the agent has used in a tab. Without it they would go on in the talk. */
  const apps = useRef(new Map<string, string>())
  const come = useEffectEvent((id: string) => {
    const now = navigator.getState()
    if (!active || !wide || !now.stack.some(isBench) || !mayComeUp(sessionId, tabs, now)) return
    // A screen that has no tab stays in its small window.
    if (!tabs.some((one) => one.id === id)) return
    cameUp.set(sessionId, id)
    bringTab()(id)
  })
  useEffect(() => {
    if (!tab) return
    if (tab.kind === "app") apps.current.set(tab.id, tab.appId)
    if (tab.kind === "desktop" || tab.kind === "screen") {
      const key = watchedKey(sessionId, tab.id)
      watch((now) => (now.includes(key) ? now : [...now, key]))
    }
    come(tab.id)
    // The rest of a tab, such as its title, changes while the agent uses it.
  }, [tab?.id, tab?.kind === "app" && tab.appId, sessionId])
  useEffect(() => {
    for (const [id, appId] of apps.current)
      if (!tabs.some((one) => one.id === id)) {
        apps.current.delete(id)
        closeInTalk(appId)
      }
  }, [tabs, closeInTalk])
}

/** What leads to the tab from the talk. Undefined where it is in front already. */
export function useShowAtWork(sessionId: string): { tab: BenchTab; show: () => void } | undefined {
  const tab = useAtWork(sessionId)
  const open = useOpenAtWork(sessionId)
  const isInFront = useOfStack(
    ({ stack, search }) => stack.some(isBench) && new URLSearchParams(search).get("tab") === tab?.id,
  )
  if (!tab || isInFront) return undefined
  return { tab, show: () => open(tab) }
}
