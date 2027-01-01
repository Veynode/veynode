import { savedAtom, strings } from "../../shell/use-saved"

/** How the person dragged the chats of a folder, by their id. `at`: when the last of them was done until then. */
export type Placed = { at: number; ids: string[] }
/** The order the person dragged the list into: its folders by their key, and the chats of each. */
export type Order = { folders: string[]; chats: Record<string, Placed> }

export function readOrder(saved: unknown): Order {
  const { folders, chats } = (saved ?? {}) as { folders?: unknown; chats?: unknown }
  return {
    folders: strings(folders),
    chats: Object.fromEntries(
      Object.entries(chats ?? {}).flatMap(([key, one]) => {
        const { at, ids } = (one ?? {}) as { at?: unknown; ids?: unknown }
        // Without a time it is of an older version: all of them were done since, for all one knows.
        return typeof at === "number" ? [[key, { at, ids: strings(ids) }]] : []
      }),
    ),
  }
}

/** Kept on this device: the list has the chats of all computers, and no one of them knows the others'. */
export const orderAtom = savedAtom("chat-order", readOrder, true)

/** The folders whose chats are folded away, by their key. */
export const closedAtom = savedAtom("closed-folders", strings, true)

/** The chats under which those that they began are shown. */
export const unfoldedAtom = savedAtom("unfolded-chats", strings, true)

/** Those that were never placed come first, as they are given: they are the newest. */
export function inOrder(items: string[] | ReadonlyMap<string, unknown>, order: string[]): string[] {
  const ids = Array.isArray(items) ? items : items.keys()
  if (!order.length) return [...ids]
  const placed = new Set(order)
  const there = Array.isArray(items) ? new Set(items) : items
  const result: string[] = []
  for (const id of ids) if (!placed.has(id)) result.push(id)
  for (const id of order) if (there.has(id)) result.push(id)
  return result
}

/** Those that were done last come first. Where the person put one it stays, until it is done with something again. */
export function byEnd(ends: ReadonlyMap<string, number>, placed?: Placed): string[] {
  // Sort the times with their ids, without looking them up on every comparison.
  const latest = (a: [string, number], b: [string, number]) => b[1] - a[1]
  if (!placed?.ids.length) {
    let last = Infinity
    for (const at of ends.values()) {
      if (at > last) return [...ends].sort(latest).map(([id]) => id)
      last = at
    }
    return [...ends.keys()]
  }

  // What has not changed since it was placed already has its final order.
  const kept = placed.ids.filter((id) => {
    const at = ends.get(id)
    return at !== undefined && at <= placed.at
  })
  const fixed = new Set(kept)
  if (fixed.size === ends.size) return kept
  const fresh: [string, number][] = []
  for (const entry of ends) if (!fixed.has(entry[0])) fresh.push(entry)
  return fresh
    .sort(latest)
    .map(([id]) => id)
    .concat(kept)
}

/** The order after what is shown was put into another one. What is not there now stays behind what it was behind. */
export function reordered(order: string[], shown: string[]): string[] {
  // Link missing folders after their old neighbour without shifting the rest on every insertion.
  type Link = { id: string; next?: Link | undefined }
  const first = new Map<string, Link>()
  let head: Link | undefined
  for (let i = shown.length - 1; i >= 0; i--) {
    head = { id: shown[i]!, next: head }
    first.set(head.id, head)
  }
  let previous: Link | undefined
  for (const id of order) {
    let link = first.get(id)
    if (!link) {
      link = { id, next: previous ? previous.next : head }
      if (previous) previous.next = link
      else head = link
      first.set(id, link)
    }
    previous = link
  }
  const all: string[] = []
  for (let link = head; link; link = link.next) all.push(link.id)
  return all
}

/** Those that another one began come right after it. `under`: whose each of them is. */
export function nested(ids: string[], under: ReadonlyMap<string, string>): string[] {
  if (!under.size) return ids
  const below = new Map<string, string[]>()
  for (const id of ids) {
    const top = under.get(id)
    if (top === undefined) continue
    const group = below.get(top)
    if (group) group.push(id)
    else below.set(top, [id])
  }
  const result: string[] = []
  for (const id of ids) {
    if (under.has(id)) continue
    result.push(id)
    const children = below.get(id)
    if (children) for (const child of children) result.push(child)
  }
  return result
}

const NONE: ReadonlyMap<string, string> = new Map()

/**
 * The order with one of them in another place, its ends included, or the very same one if that is where it is. One goes
 * with those `under` it, and those stay there.
 */
export function movedTo(ids: string[], id: string, place: number, under = NONE): string[] {
  const from = ids.indexOf(id)
  const to = Math.max(0, Math.min(ids.length - 1, place))
  if (from < 0 || from === to) return ids
  const moved = ids.toSpliced(from, 1)
  moved.splice(to, 0, id)
  const now = nested(moved, under)
  return now.every((one, i) => one === ids[i]) ? ids : now
}

/** A keyboard move crosses the next sibling, skipping children of other chats. */
export function stepped(ids: string[], id: string, by: -1 | 1, under = NONE): string[] {
  const parent = under.get(id)
  for (let i = ids.indexOf(id) + by; i >= 0 && i < ids.length; i += by) {
    if (under.get(ids[i]!) === parent) return movedTo(ids, id, i, under)
  }
  return ids
}
