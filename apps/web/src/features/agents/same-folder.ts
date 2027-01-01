import type { Pull, Session } from "@veynode/protocol"

import { sameList } from "../../data/by-frame"
import type { Place } from "../../data/nodes"
import type { Folder } from "./folders"

/** Whether all else of both is the same one. */
function sameBut(a: object, b: object, but: (key: string) => boolean): boolean {
  if (a === b) return true
  const before = a as Record<string, unknown>
  const now = b as Record<string, unknown>
  return Object.keys({ ...a, ...b }).every((key) => before[key] === now[key] || but(key))
}

const sameMap = (a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>): boolean =>
  a === b || (a.size === b.size && [...a].every(([id, by]) => b.get(id) === by))

type Shown = {
  /** `today`: the times of its chats are dates from the next day on. */
  folder: Pick<Folder, "key" | "place" | "placeOf" | "inside" | "under"> & { today: string }
  shown: Session[]
  ids: string[]
  unfolded: ReadonlySet<string>
  used: ReadonlyMap<string, Place>
  pulls: Record<string, Pull>
}

/**
 * Whether a folder looks as before. All of them are made anew with each word of any computer, mostly about one chat.
 */
export function sameFolder<P extends Shown>(a: P, b: P): boolean {
  const { inside } = b.folder
  const isSame: Record<keyof Shown, () => boolean> = {
    folder: () =>
      a.folder.key === b.folder.key &&
      a.folder.today === b.folder.today &&
      sameList(a.folder.inside, inside) &&
      sameMap(a.folder.under, b.folder.under) &&
      a.folder.place === b.folder.place &&
      // Those that are pinned are of several computers.
      (b.folder.place !== undefined || inside.every(({ id }) => a.folder.placeOf(id) === b.folder.placeOf(id))),
    shown: () => sameList(a.shown, b.shown),
    ids: () => sameList(a.ids, b.ids),
    // Of these only what is about its own chats.
    unfolded: () => inside.every(({ id }) => a.unfolded.has(id) === b.unfolded.has(id)),
    used: () => inside.every(({ id }) => a.used.get(id) === b.used.get(id)),
    pulls: () => inside.every(({ id }) => a.pulls[id] === b.pulls[id]),
  }
  return sameBut(a, b, (key) => isSame[key as keyof Shown]?.() ?? false)
}
