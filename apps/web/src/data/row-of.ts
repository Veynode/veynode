import type { Session } from "@veynode/protocol"

/**
 * A session as a list shows it: one row, whatever chats are in it. What it does is what that one of them does which
 * concerns the person most.
 */
export type Row = Session & {
  /** Another chat of it waits for them, or was done unseen: there the row leads, and there it is answered. */
  speaks?: string | undefined
  /** The agents of all its chats, each once. Only where there are several. */
  agents?: string[] | undefined
}

const rankOf = ({ status, takeover, background, unseen }: Session) => {
  if (status === "waiting" || takeover) return 3
  if (status === "running" || background) return 2
  return unseen ? 1 : 0
}

const latest = (all: (number | undefined)[]) => {
  const known = all.filter((at) => at !== undefined)
  return known.length > 0 ? Math.max(...known) : undefined
}

function rowOf(session: Session, others: Session[]): Row {
  const all = [session, ...others]
  // The first of the same rank, which is the session itself if it is among them.
  const one = all.reduce((most, next) => (rankOf(next) > rankOf(most) ? next : most))
  const rank = rankOf(one)
  const agents = [...new Set(all.flatMap(({ agent }) => agent ?? []))]
  const said = rank > 0 ? one : all.reduce((last, next) => (next.updatedAt > last.updatedAt ? next : last))
  return {
    ...session,
    status: one.status,
    asking: one.asking,
    takeover: one.takeover,
    background: one.background,
    unseen: one.unseen,
    said: said.said,
    failed: said.failed,
    updatedAt: Math.max(...all.map(({ updatedAt }) => updatedAt)),
    busySince: one.busySince,
    endedAt: latest(all.map(({ endedAt }) => endedAt)),
    askedAt: latest(all.map(({ askedAt }) => askedAt)),
    speaks: one !== session && (rank === 3 || rank === 1) ? one.id : undefined,
    agents: agents.length > 1 ? agents : undefined,
  }
}

type Known = { sessions: Session[]; sides: Session[] }
const made = new WeakMap<Session[], { sides: Session[]; rows: Row[] }>()

/** The rows for what a computer has. The same ones as long as nothing of it changed. */
export function rowsOf({ sessions, sides }: Known): Row[] {
  const known = made.get(sessions)
  if (known?.sides === sides) return known.rows
  const inside = new Map<string, Session[]>()
  for (const one of sides)
    if (one.parentSessionId !== undefined && one.full)
      inside.set(one.parentSessionId, [...(inside.get(one.parentSessionId) ?? []), one])
  const rows =
    inside.size === 0
      ? sessions
      : sessions.map((session) => {
          const others = inside.get(session.id)
          return others ? rowOf(session, others) : session
        })
  made.set(sessions, { sides, rows })
  return rows
}
