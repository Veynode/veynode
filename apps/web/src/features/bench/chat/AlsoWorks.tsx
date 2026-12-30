import type { Session } from "@veynode/protocol"

import { usePlace } from "../../../data/node"

/** While two chats of a session work in the same folder, each says so of the other: they may change the same files. */
export function AlsoWorks({ session, className }: { session: Session; className: string }) {
  const { view } = usePlace(session.id)
  if (session.status === "idle" || session.noFolder) return null
  const of = session.parentSessionId ?? session.id
  const others = [...view.sessions, ...view.sides].filter(
    (one) =>
      one.id !== session.id &&
      (one.id === of || (one.full && one.parentSessionId === of)) &&
      (one.status !== "idle" || one.background),
  )
  const [first] = others
  if (!first) return null
  const name = [...view.agents, ...view.removedAgents].find(({ id }) => id === first.agent)?.name ?? "Another agent"
  return (
    <p className={`px-2 text-xs text-muted-foreground ${className}`}>
      {others.length === 1 ? `${name} is` : `${others.length} other chats are`} working in this folder too
    </p>
  )
}
