import type { Session, SessionStatus } from "@veynode/protocol"

import { isPlaceHeld, type Place } from "../../data/nodes"
import { NO_FOLDER } from "./folder-name"

type Source = { id: Place["id"]; sessions: Session[] }
const indexed = new WeakMap<Session[], { sources: Source[]; sourceOf: Map<string, number>; branches: string[] }>()

/** Keep the order and branch keys across changes to a computer's name, status or permissions.
 * Only its position is cached: rows must always read the current place. */
export function sourcesOf(sessions: Session[], places: Pick<Place, "id" | "node">[]) {
  const known = indexed.get(sessions)
  if (
    known &&
    known.sources.length === places.length &&
    places.every(
      ({ id, node }, i) => known.sources[i]!.id === id && known.sources[i]!.sessions === node.view().sessions,
    )
  )
    return known
  const sourceOf = new Map<string, number>()
  const sources = places.map(({ id, node }) => ({ id, sessions: node.view().sessions }))
  const branches = sources.map((source, index) => {
    const keys: string[] = []
    for (const { id, branch, endedAt } of source.sessions) {
      sourceOf.set(id, index)
      if (branch) keys.push(`${id}:${branch}:${endedAt}`)
    }
    return keys.join(" ")
  })
  const result = { sources, sourceOf, branches }
  indexed.set(sessions, result)
  return result
}

/**
 * A folder of a computer, with the chats that work in it. There is always one. `under`: those that an agent began in
 * another chat of the folder, with that one. What those began in turn is under the same.
 */
export type Folder = {
  key: string
  /** Undefined for those that are pinned: they are of all folders and computers. */
  place: Place | undefined
  /** The computer of each. */
  placeOf: (id: string) => Place | undefined
  inside: Session[]
  under: ReadonlyMap<string, string>
}

export function underIn(inside: ReadonlyMap<string, Session>): ReadonlyMap<string, string> {
  const under = new Map<string, string>()
  // Children can arrive before their parents. Remember the whole path, keeping map order in the outer loop.
  const tops = new Map<string, string>()
  for (const { id, startedBy } of inside.values()) {
    if (startedBy === undefined) continue
    let top = inside.get(startedBy)
    if (!top) continue
    if (top.startedBy === undefined) {
      under.set(id, top.id)
      continue
    }
    const path: string[] = []
    while (top.id !== id && top.startedBy !== undefined) {
      const known = tops.get(top.id)
      if (known !== undefined) {
        top = inside.get(known)!
        break
      }
      const next = inside.get(top.startedBy)
      if (!next || next.id === id || path.length >= inside.size) break
      path.push(top.id)
      top = next
    }
    if (top.startedBy !== id && top.id !== id) {
      tops.set(id, top.id)
      for (const parent of path) tops.set(parent, top.id)
    }
    under.set(id, top.id)
  }
  return under
}

/** Each session without a folder has one of its own; to the person they are together. */
export const keyOf = ({ id }: Pick<Place, "id">, { cwd, noFolder }: Session): string =>
  `${id ?? ""} ${noFolder ? NO_FOLDER : cwd}`

/** What a chat does, as a list shows it: it still works while something of its own does in the background, or its project comes. */
export function doingOf({ status, background, settingUp }: Session): SessionStatus {
  if (status !== "idle") return status
  if (settingUp?.is === "failed") return "waiting"
  return background || settingUp?.is === "going" || settingUp?.is === "waiting" ? "running" : status
}

/**
 * What there is to say of a chat beside its title. `done`: its agent is, and nobody has looked at that yet. The person
 * sees it now in the chat that is `open`.
 */
export type Mark = Exclude<SessionStatus, "idle"> | "done"

export function markOf(session: Session, open?: string): Mark | undefined {
  const status = doingOf(session)
  return status === "idle" ? (session.unseen && session.id !== open ? "done" : undefined) : status
}

/**
 * When a chat last came to the person: it was done, or asked them something. One that never did has when it began. That
 * stays as it is while it works, and once they have answered.
 */
export const endOf = ({ endedAt, createdAt, askedAt = 0 }: Session): number => Math.max(endedAt ?? createdAt, askedAt)

/** The one mark for the chats of a folder: one that waits for the person comes first. */
export function markIn({ placeOf, inside }: Pick<Folder, "placeOf" | "inside">, open?: string): Mark | undefined {
  let best: Mark | undefined
  for (const session of inside) {
    const place = placeOf(session.id)
    if (!place || !isPlaceHeld(place)) continue
    const mark = markOf(session, open)
    if (mark === "waiting") return mark
    if (mark === "running" || !best) best = mark
  }
  return best
}
