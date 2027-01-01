import type { Session } from "@veynode/protocol"

import { doingOf } from "../../agents/folders"

export const asks = (session: Session) => doingOf(session) === "waiting"

/** It asks them something, or it failed and they have not opened it since. */
export const needsPerson = (session: Session): boolean =>
  asks(session) || (doingOf(session) === "idle" && session.failed === true && session.unseen === true)

/**
 * The chats that need the person (`needs`), from the lowest up. Those of `before` keep their places, whatever they do since, and one
 * that comes later stands above them: nothing moves under the person's pointer. An agent that asks is held up, so these
 * come before those that failed, and of each the latest first.
 */
export function waitingOf(sessions: Session[], before: string[], needs = needsPerson): Session[] {
  const known = new Map(sessions.map((session) => [session.id, session]))
  const kept = before.flatMap((id) => known.get(id) ?? [])
  const askedAt = ({ asking, updatedAt }: Session) => asking?.at ?? updatedAt
  const coming = sessions
    .filter((session) => needs(session) && !before.includes(session.id))
    .toSorted((a, b) => Number(asks(b)) - Number(asks(a)) || askedAt(b) - askedAt(a))
  return [...kept, ...coming]
}
