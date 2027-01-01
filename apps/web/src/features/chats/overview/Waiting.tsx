import { useEffect, useRef, useState } from "react"

import { sameList } from "../../../data/by-frame"
import { nodes, useOfNodes } from "../../../data/node"
import { isPlaceHeld } from "../../../data/nodes"
import { rowsOf } from "../../../data/row-of"
import { asks, needsPerson, waitingOf } from "./needs-person"
import { WaitingChat } from "./WaitingChat"

/** So many are there at once. Of the others it says how many they are. */
const SHOWN = 3
/** And on a phone, where each has its whole command and large buttons. */
const SHOWN_FLOATING = 1
/** One that no longer needs the person is still there for so long, with what they answered. */
const STAYS_MS = 3000

/** What a chat does now, nobody knows without its node. */
const rowsNow = () =>
  nodes
    .view()
    .live.flatMap((place) => (isPlaceHeld(place) ? rowsOf(place.view) : []))
    .filter(({ archivedAt }) => archivedAt === undefined)

/**
 * The chats that need the person, right over the composer. Without any there is nothing. `floats`: over the list of a
 * phone, which has those that failed, so that only what an agent asks is here. `isAway`: it is out of the way for now.
 */
export function Waiting({ floats = false, isAway = false }: { floats?: boolean; isAway?: boolean }) {
  const needs = floats ? asks : needsPerson
  const most = floats ? SHOWN_FLOATING : SHOWN
  const [kept, setKept] = useState<string[]>([])
  const [showsAll, setShowsAll] = useState(false)
  const [isPointedAt, setPointedAt] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  const chats = useOfNodes(() => waitingOf(rowsNow(), kept, needs), sameList)
  const ids = chats.map(({ id }) => id)
  if (!sameList(ids, kept)) setKept(ids)
  const isOver = chats.some((chat) => !needs(chat))
  useEffect(() => {
    // Nothing moves under the pointer.
    if (!isOver || isPointedAt) return
    const timer = setTimeout(() => {
      const needing = new Set(rowsNow().flatMap((row) => (needs(row) ? row.id : [])))
      setKept((now) => now.filter((id) => needing.has(id)))
    }, STAYS_MS)
    return () => clearTimeout(timer)
  }, [isOver, isPointedAt, needs])
  const more = chats.slice(most).filter(needs).length
  if (showsAll && chats.length <= most) setShowsAll(false)
  // The first is the lowest, next to the composer.
  useEffect(() => {
    if (showsAll) list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [showsAll])
  if (chats.length === 0) return null
  const shown = showsAll ? chats : chats.slice(0, most)
  return (
    <section
      data-slot="waiting"
      aria-label="Needs you"
      data-floats={floats || undefined}
      data-away={isAway || undefined}
      inert={isAway}
      onPointerEnter={() => setPointedAt(true)}
      onPointerLeave={() => setPointedAt(false)}
    >
      {(showsAll || more > 0) && (
        <button type="button" aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)}>
          {showsAll ? "Show fewer" : more === 1 ? "1 more needs you" : `${more} more need you`}
        </button>
      )}
      <ul ref={list}>
        {shown.toReversed().map((session) => (
          <WaitingChat key={session.id} session={session} />
        ))}
      </ul>
    </section>
  )
}
