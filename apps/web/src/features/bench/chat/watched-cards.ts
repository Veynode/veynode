import type { Watched } from "@veynode/chat"
import type { Timeline } from "@veynode/chat/log"
import { useMode, usePage } from "@veynode/navigation/react"
import { type BenchTab, WATCHES_SINCE } from "@veynode/protocol"
import { atom, useAtomValue, useSetAtom } from "jotai"
import { useEffect } from "react"

import { useOfSession, usePlace } from "../../../data/node"
import { canDecode } from "../../../shell/frames"
import { useBenchTabs } from "../use-tabs"
import { isSameSite } from "./coming-up"
import { useAtWork } from "./use-at-work"

export type WatchedTab = Extract<BenchTab, { kind: "web" | "desktop" | "screen" }>
/** `at`: the call that the agent began to use it with. */
export type WatchedCard = { id: string; tab: WatchedTab; at: string; isClosed?: true }

/** By session, the oldest first. */
export const watchedCardsAtom = atom<Partial<Record<string, WatchedCard[]>>>({})
/** By the card's id: it has shown something, so there is a last picture. */
const picturedAtom = atom<Partial<Record<string, true>>>({})
/** Whether the person sees the card, or the App with this id where it runs in the talk. Undefined: nobody knows yet, as it has just come. */
const inSightAtom = atom<Partial<Record<string, boolean>>>({})
export const seeAtom = atom(null, (_get, set, id: string, sees: boolean) =>
  set(inSightAtom, (now) => (now[id] === sees ? now : { ...now, [id]: sees })),
)
export const picturedNowAtom = atom(null, (_get, set, id: string) =>
  set(picturedAtom, (now) => (now[id] ? now : { ...now, [id]: true })),
)
export const closeCardAtom = atom(null, (_get, set, sessionId: string, id: string) =>
  set(watchedCardsAtom, (now) => ({
    ...now,
    [sessionId]: now[sessionId]?.map((card) => (card.id === id ? { ...card, isClosed: true as const } : card)),
  })),
)

/** Those before are not worth the memory. */
const MOST = 12
/** A card that has come is drawn by then, unless the person is further up in the talk. */
const DRAWN_MS = 600
const NONE: WatchedCard[] = []

/**
 * The cards once the agent uses this. Each thing has one, a site too, whatever page of it: where the agent began with it
 * in the last turn that it did. One that it comes back to in a turn goes on there, and one that the person has closed
 * stays closed.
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

const canWatch = (tab: BenchTab, protocol: number): tab is WatchedTab =>
  tab.kind === "web" ? protocol >= WATCHES_SINCE : (tab.kind === "desktop" || tab.kind === "screen") && canDecode()

/** The cards in the talk of a session, and a new one for what the agent begins to use. Without a timeline it is not read yet. */
export function useWatchedCards(sessionId: string, timeline: Timeline | undefined): Watched[] {
  const { active } = usePage()
  const { protocol } = usePlace(sessionId).view
  const setCards = useSetAtom(watchedCardsAtom)
  const setInSight = useSetAtom(inSightAtom)
  const atWork = useAtWork(sessionId)
  const { panes } = useBenchTabs(sessionId)
  const phone = useMode() === "stack"
  const cards = useAtomValue(watchedCardsAtom)[sessionId] ?? NONE
  const pictured = useAtomValue(picturedAtom)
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
  const newest = cards.at(-1)?.id
  useEffect(() => {
    if (newest === undefined) return
    const timer = setTimeout(
      () => setInSight((all) => (all[newest] === undefined ? { ...all, [newest]: false } : all)),
      DRAWN_MS,
    )
    return () => clearTimeout(timer)
  }, [newest, setInSight])

  const fronts = panes.map(({ front }) => front?.id)
  return cards
    .filter(({ isClosed }) => !isClosed)
    .map(({ id, at, tab }) => {
      // One picture of it is enough. On a phone the bench lies over the talk, which is as it was afterwards.
      const isBeside = !phone && fronts.includes(tab.id)
      return { id, at, isOpen: !isBeside && (pictured[id] === true || now?.id === tab.id) }
    })
}

/** Whether the person sees in the talk what is in this tab, so that nothing else has to say that the agent uses it. */
export function useIsInTalk(sessionId: string, of: BenchTab | undefined): boolean {
  const card = useAtomValue(watchedCardsAtom)[sessionId]?.findLast(({ tab }) => tab.id === of?.id)
  const inSight = useAtomValue(inSightAtom)
  if (of?.kind === "app") return inSight[of.appId] === true
  return card !== undefined && !card.isClosed && inSight[card.id] !== false
}

/** Whether the agent uses what is in this tab now. */
export const useIsUsed = (sessionId: string, tabId: string | undefined): boolean =>
  useOfSession(sessionId, ({ loaded, state }) => loaded && state.atWork === tabId)
