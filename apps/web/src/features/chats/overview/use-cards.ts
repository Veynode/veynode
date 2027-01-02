import { useAtom } from "jotai"
import { useState } from "react"

import { sameList } from "../../../data/by-frame"
import { nodes, useOfNodes } from "../../../data/node"
import type { Place } from "../../../data/nodes"
import { tell } from "../../../shell/tell"
import { savedAtom, strings } from "../../../shell/use-saved"
import { movedTo, reordered } from "../../agents/order"
import { setPinned } from "../../agents/use-pin"
import { type Card, changesFor, inPlace, pinnedIn, sameCards, startOf, staying } from "./pinned"

/** Kept on this device, as the order of the chats is: no computer knows what the others have. */
const orderAtom = savedAtom("pin-order", strings, true)

/** The chats the list has in its group Pinned, the one that was pinned first first. */
const pinnedChats = (): string[] =>
  nodes
    .view()
    .sessions.filter(({ pinnedAt, archivedAt }) => pinnedAt !== undefined && archivedAt === undefined)
    .sort((a, b) => a.pinnedAt! - b.pinnedAt!)
    .map(({ id }) => id)

const keysOf = (cards: Card[]) => cards.map(({ key }) => key)

/**
 * What is pinned, and how that is changed. `start`: whose tools are there until the person has chosen (`startOf`).
 */
export function usePinned(places: Place[], start: Place | undefined) {
  const [order, setOrder] = useAtom(orderAtom)
  const chats = useOfNodes(pinnedChats, sameList)
  return {
    now: pinnedIn(places, chats, start),
    pin: (card: Card, is: boolean) => {
      // One that comes back does so at the end, as any other.
      if (is) setOrder(order.filter((key) => key !== card.key))
      if (card.kind === "chat") {
        const { node } = nodes.of(card.id)
        const session = node.view().sessions.find(({ id }) => id === card.id)
        if (session) setPinned(node, session, is)
        return
      }
      for (const { place, change } of changesFor(card, is, start))
        void place.node.request("config/set", change).catch(tell)
    },
  }
}

/** The list as it was while the same is in it, so that nothing is drawn again when only the page is left or seen. */
function useSameCards(now: Card[]): Card[] {
  const [last, setLast] = useState(now)
  if (sameCards(last, now)) return last
  setLast(now)
  return now
}

/**
 * The cards in the person's order. Once the page is settled each stays where it is. `hasStart`: it has the tools of a
 * computer until the person has chosen, and not only what they pinned.
 */
export function useCards(places: Place[], isSettled: boolean, hasStart: boolean) {
  const [order, setOrder] = useAtom(orderAtom)
  const [kept, setKept] = useState<Card[]>()
  /** How they were when one was lifted. */
  const [lifted, setLifted] = useState<Card[]>()
  const start = isSettled && hasStart ? startOf(places) : undefined
  const { now, pin } = usePinned(places, start)
  const cards = useSameCards(kept ? staying(kept, now, places) : inPlace(now, order))
  const next = isSettled || lifted ? cards : undefined
  if (next ? !kept || !sameList(keysOf(kept), keysOf(next)) : kept) setKept(next)

  const put = (key: string, to: number): Card[] => {
    const byKey = new Map(cards.map((card) => [card.key, card]))
    const moved = movedTo([...byKey.keys()], key, to).map((one) => byKey.get(one)!)
    setKept(moved)
    return moved
  }
  const keep = (those: Card[]) => setOrder(reordered(order, keysOf(those)))
  return {
    cards,
    /** What is there is not the person's choice yet. */
    isStart: start !== undefined,
    lift: () => setLifted(cards),
    /** `over`: the one whose place it takes. */
    moveOver: (key: string, over: string) => void put(key, keysOf(cards).indexOf(over)),
    drop: (isKept: boolean) => {
      if (isKept) keep(cards)
      else if (lifted) setKept(lifted)
      setLifted(undefined)
    },
    step: (key: string, by: number) => keep(put(key, keysOf(cards).indexOf(key) + by)),
    pin,
  }
}

export type Cards = ReturnType<typeof useCards>
