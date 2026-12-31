import type { Watched } from "@veynode/chat"
import type { Timeline } from "@veynode/chat/log"
import { usePage } from "@veynode/navigation/react"
import { type BenchTab, WATCHES_SINCE } from "@veynode/protocol"
import { atom, useAtomValue, useSetAtom } from "jotai"
import { useEffect } from "react"

import { usePlace } from "../../../data/node"
import { useOfSession } from "../../../data/use-session"
import { canDecode } from "../../../shell/frames"
import { isSameSite } from "./coming-up"
import { useAtWork } from "./use-at-work"

export type WatchedTab = Extract<BenchTab, { kind: "web" | "desktop" | "screen" }>
/** `at`: the call that the agent began to use it with. */
export type WatchedCard = { id: string; tab: WatchedTab; at: string }

/** By session, the oldest first. */
export const watchedCardsAtom = atom<Partial<Record<string, WatchedCard[]>>>({})
/** Those before are not worth the memory. */
const MOST = 12
const NONE: WatchedCard[] = []

/**
 * The cards once the agent uses this. Each thing has one, a site too, whatever page of it: where the agent began with it
 * in the last turn that it did. One that it comes back to in a turn goes on there.
 */
export function withCard(
  cards: WatchedCard[],
  sessionId: string,
  tab: WatchedTab,
  items: Timeline["items"],
): WatchedCard[] {
  const turn = items.slice(items.findLastIndex((item) => item.kind === "prompt" && !item.waited) + 1)
  if (cards.some((card) => card.tab.id === tab.id && turn.some(({ id }) => id === card.at))) return cards
  const byId = new Map(turn.map((item) => [item.id, item]))
  let call = turn.findLast((item) => item.kind === "tool" && !item.byPerson && !item.forFile)
  // What a subagent does is in the call that started it.
  while (call?.parent !== undefined && byId.has(call.parent)) call = byId.get(call.parent)
  if (!call) return cards
  return [
    ...cards.filter((card) => !isSame(card.tab, tab)),
    { id: `${sessionId} ${tab.id} ${call.id}`, tab, at: call.id },
  ].slice(-MOST)
}

const isSame = (one: WatchedTab, other: WatchedTab): boolean =>
  one.id === other.id || (one.kind === "web" && other.kind === "web" && isSameSite(one.url, other.url))

export const canWatch = (tab: BenchTab, protocol: number): tab is WatchedTab =>
  tab.kind === "web" ? protocol >= WATCHES_SINCE : (tab.kind === "desktop" || tab.kind === "screen") && canDecode()

/** The cards in the talk of a session, and a new one for what the agent begins to use. Without a timeline it is not read yet. */
export function useWatchedCards(sessionId: string, timeline: Timeline | undefined): Watched[] {
  const { active } = usePage()
  const { protocol } = usePlace(sessionId).view
  const setCards = useSetAtom(watchedCardsAtom)
  const atWork = useAtWork(sessionId)
  const items = timeline?.items
  const now = atWork && canWatch(atWork, protocol) ? atWork : undefined
  useEffect(() => {
    if (!active || !now || !items) return
    setCards((all) => {
      const before = all[sessionId] ?? NONE
      const after = withCard(before, sessionId, now, items)
      return after === before ? all : { ...all, [sessionId]: after }
    })
  }, [active, now, items, sessionId, setCards])
  return useAtomValue(watchedCardsAtom)[sessionId] ?? NONE
}

/** Whether the agent uses what is in this tab now. */
export const useIsUsed = (sessionId: string, tabId: string | undefined): boolean =>
  useOfSession(sessionId, ({ loaded, state }) => loaded && state.atWork === tabId)
