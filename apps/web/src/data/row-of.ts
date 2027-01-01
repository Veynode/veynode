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

function rowOf(session: Session, others: Session[]): Row {
  let one = session
  let rank = rankOf(session)
  let latest = session
  let { endedAt, askedAt } = session
  const agents = new Set<string>()
  if (session.agent !== undefined) agents.add(session.agent)
  for (const other of others) {
    // The first of the same rank wins, including the session itself.
    const next = rankOf(other)
    if (next > rank) {
      one = other
      rank = next
    }
    if (other.updatedAt > latest.updatedAt) latest = other
    if (other.endedAt !== undefined && (endedAt === undefined || other.endedAt > endedAt)) endedAt = other.endedAt
    if (other.askedAt !== undefined && (askedAt === undefined || other.askedAt > askedAt)) askedAt = other.askedAt
    if (other.agent !== undefined) agents.add(other.agent)
  }
  const said = rank > 0 ? one : latest
  return {
    ...session,
    status: one.status,
    asking: one.asking,
    takeover: one.takeover,
    background: one.background,
    unseen: one.unseen,
    said: said.said,
    failed: said.failed,
    updatedAt: latest.updatedAt,
    busySince: one.busySince,
    endedAt,
    askedAt,
    speaks: one !== session && (rank === 3 || rank === 1) ? one.id : undefined,
    agents: agents.size > 1 ? [...agents] : undefined,
  }
}

type Known = { sessions: Session[]; sides: Session[] }
type Groups = { members: Session[]; inside: Map<string, Session[]>; rows: WeakMap<Session, Row> }
const made = new WeakMap<Session[], { groups: Groups; rows: Row[]; parents: number[] }>()
const grouped = new WeakMap<Session[], Groups>()

/** Order breaks ties between chats of the same rank. */
function unchanged(before: Session[] | undefined, now: Session[]) {
  return before?.length === now.length && now.every((one, i) => one === before[i])
}

function groupsOf(sides: Session[], before: Groups | undefined) {
  const known = grouped.get(sides)
  if (known) return known
  const members = sides.filter((one) => one.parentSessionId !== undefined && one.full)
  // Side questions and scheduled runs never contribute to a row.
  if (before && unchanged(before.members, members)) {
    grouped.set(sides, before)
    return before
  }
  const inside = new Map<string, Session[]>()
  for (const one of members) {
    const id = one.parentSessionId!
    const group = inside.get(id)
    if (group) group.push(one)
    else inside.set(id, [one])
  }
  const groups = { members, inside, rows: new WeakMap<Session, Row>() }
  grouped.set(sides, groups)
  return groups
}

function groupedRow(session: Session, others: Session[], groups: Groups, before: Groups | undefined, prior: Row): Row {
  const cached = groups.rows.get(session)
  if (cached) return cached
  const row = unchanged(before?.inside.get(session.id), others) ? prior : rowOf(session, others)
  groups.rows.set(session, row)
  return row
}

function sameParents(a: Groups, b: Groups) {
  if (a.inside.size !== b.inside.size) return false
  for (const id of a.inside.keys()) if (!b.inside.has(id)) return false
  return true
}

/** The rows for what a computer has. The same ones as long as nothing of it changed. */
export function rowsOf({ sessions, sides }: Known): Row[] {
  const known = made.get(sessions)
  const groups = groupsOf(sides, known?.groups)
  if (known?.groups === groups) return known.rows
  // With the same main list and parent ids, a side chat can affect only these positions.
  const prior = known?.rows ?? sessions
  let rows = prior
  let parents: number[] = []
  const update = (i: number, others: Session[] | undefined) => {
    const session = sessions[i]!
    const row = others ? groupedRow(session, others, groups, known?.groups, prior[i]!) : session
    if (row === prior[i]) return
    if (rows === prior) rows = prior.slice()
    rows[i] = row
  }
  if (!groups.inside.size) rows = sessions
  else if (known && sameParents(known.groups, groups)) {
    parents = known.parents
    for (const i of parents) update(i, groups.inside.get(sessions[i]!.id))
  } else {
    for (let i = 0; i < sessions.length; i++) {
      const session = sessions[i]!
      const others = groups.inside.get(session.id)
      if (others) parents.push(i)
      if (others || session !== prior[i]) update(i, others)
    }
  }
  made.set(sessions, { groups, rows, parents })
  return rows
}
