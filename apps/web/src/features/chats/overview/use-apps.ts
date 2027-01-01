import { usePage } from "@veynode/navigation/react"
import { useEffect, useState } from "react"

import type { Place } from "../../../data/nodes"
import { type Offered, pinnedBy, refreshed, type Row, rowOf } from "./offered"

/** A computer that has not answered by then may never do. */
const ANSWER_MS = 1500

/** The page is seen, and the computers have answered. From then on, until it is left, nothing on it moves. */
export function useSettled(places: Place[]): boolean {
  const isConnecting = places.some(({ view }) => view.status === "connecting")
  const { active } = usePage()
  const [isLate, setLate] = useState(false)
  useEffect(() => {
    if (!active) return
    const timer = setTimeout(() => setLate(true), ANSWER_MS)
    return () => {
      clearTimeout(timer)
      setLate(false)
    }
  }, [active])
  return active && (isLate || !isConnecting)
}

/** The Apps the person pinned. Each stays where it is once the page is settled. */
export function useApps(places: Place[], isSettled: boolean): Offered[] {
  const [kept, setKept] = useState<Row>()
  // Before the first computer answers there are no chats either that a row would move.
  const hasBegun = kept !== undefined || places.some(({ view }) => view.status === "online")
  const row = isSettled && hasBegun ? rowOf(places, kept) : undefined
  if (row !== kept) setKept(row)
  const now = pinnedBy(places)
  return row ? refreshed(row.apps, now) : now
}
