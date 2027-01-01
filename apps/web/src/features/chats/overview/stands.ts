import type { Session } from "@veynode/protocol"

import { doingOf } from "../../agents/folders"

/** It asks them something, or it failed and they have not opened it since. */
export const needsPerson = (session: Session): boolean => {
  const status = doingOf(session)
  return status === "waiting" || (status === "idle" && session.failed === true && session.unseen === true)
}

/** What needs the person, what works, and what was done last. */
type Column = 0 | 1 | 2
/** Its column, and its place there: the lower comes first. */
type Stand = { column: Column; at: number }
export type Stands = ReadonlyMap<string, Stand>

export const NOBODY: Stands = new Map()

/**
 * Who stands where. One that has its place in `before` keeps it, whatever it does since, and one that comes later goes to
 * the end: nothing moves under the person's finger. The very same as before when nobody came.
 */
export function standsOf(sessions: Session[], before: Stands): Stands {
  const asks: Session[] = []
  const failed: Session[] = []
  const working: Session[] = []
  const finished: Session[] = []
  for (const session of sessions) {
    if (before.has(session.id)) continue
    const status = doingOf(session)
    if (status === "waiting") asks.push(session)
    else if (status === "running") working.push(session)
    else if (session.failed && session.unseen) failed.push(session)
    // A terminal is never done, and a chat without a title was never begun.
    else if (session.agent !== undefined && session.title !== "") finished.push(session)
  }
  if (!asks.length && !failed.length && !working.length && !finished.length) return before

  const next = new Map(before)
  const ends: [number, number, number] = [0, 0, 0]
  for (const { column, at } of before.values()) ends[column] = Math.max(ends[column], at + 1)
  const add = (column: Column, chats: Session[]) => {
    for (const { id } of chats) next.set(id, { column, at: ends[column]++ })
  }
  const askedAt = ({ asking, updatedAt }: Session) => asking?.at ?? updatedAt
  const latest = (a: Session, b: Session) => b.updatedAt - a.updatedAt
  // An agent that asks is held up, and one that failed is not.
  add(
    0,
    asks.sort((a, b) => askedAt(a) - askedAt(b)),
  )
  add(0, failed.sort(latest))
  add(
    1,
    working.sort((a, b) => a.updatedAt - b.updatedAt),
  )
  add(2, finished.filter((one) => !next.has(one.id)).sort(latest))
  return next
}

/** A missing computer leaves holes in the saved order. Only the visible cards take up space. */
export function columnsOf(sessions: Session[], stands: Stands): [Session[], Session[], Session[]] {
  const columns: [(Session | Session[])[], (Session | Session[])[], (Session | Session[])[]] = [[], [], []]
  for (const session of sessions) {
    const stand = stands.get(session.id)
    if (!stand) continue
    const column = columns[stand.column]
    const previous = column[stand.at]
    if (Array.isArray(previous)) previous.push(session)
    else column[stand.at] = previous ? [previous, session] : session
  }
  return [columns[0].flat(), columns[1].flat(), columns[2].flat()]
}
