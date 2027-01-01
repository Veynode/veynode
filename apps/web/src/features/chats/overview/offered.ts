import { type Place, placeKey } from "../../../data/nodes"
import { offeredApps } from "../../bench/offered-apps"

/** An App that the person can open without a chat. `detail`: what tells it from another one with the same title. */
export type Offered = { place: Place; server: string; tool: string; title: string; detail?: string }

export const keyOf = ({ place, server, tool }: Offered): string => `${placeKey(place)} ${server} ${tool}`

const isPinned = ({ place, server, tool }: Offered): boolean =>
  place.view.config.pinnedApps.some((pin) => pin.server === server && pin.tool === tool)

/** The first page's row. `pins`: what each computer that was there had pinned, by its key. */
export type Row = { apps: Offered[]; pins: ReadonlyMap<string, string> }

/**
 * The row as it stays: what comes later goes to its end, and what goes keeps its place. Where there was none, none comes:
 * it would move the chats. Only when the person pins one or takes one away is it made anew. The very same as before when
 * nothing of that happened.
 */
export function rowOf(places: Place[], before: Row | undefined): Row {
  const now = pinnedBy(places)
  const pins = new Map(before?.pins)
  let isChanged = false
  let isNew = false
  for (const place of places) {
    if (place.view.status !== "online") continue
    const key = placeKey(place)
    const pinned = JSON.stringify(place.view.config.pinnedApps)
    const last = pins.get(key)
    if (last === pinned) continue
    if (last === undefined) isNew = true
    else isChanged = true
    pins.set(key, pinned)
  }
  if (!before) return { apps: now, pins }
  if (isChanged) {
    // Of a computer that is away nothing was taken: its Apps stay, after the others.
    const away = before.apps.filter(({ place }) =>
      places.some((one) => placeKey(one) === placeKey(place) && one.view.status !== "online"),
    )
    return { apps: [...now, ...away], pins }
  }
  const known = new Set(before.apps.map(keyOf))
  const coming = before.apps.length === 0 ? [] : now.filter((one) => !known.has(keyOf(one)))
  if (coming.length > 0) return { apps: [...before.apps, ...coming], pins }
  return isNew ? { apps: before.apps, pins } : before
}

/** The Apps of one computer, whether pinned or not. */
export const appsOf = (place: Place): Offered[] =>
  place.view.status !== "online"
    ? []
    : offeredApps(place.view.servers, true).map(({ server, tool, title }) => ({ place, server, tool, title }))

/** Those the person pinned, of all computers that are there. Each computer's are in the order they were pinned in. */
export function pinnedBy(places: Place[]): Offered[] {
  const all = places.flatMap((place) => {
    const { pinnedApps } = place.view.config
    const at = ({ server, tool }: Offered) => pinnedApps.findIndex((pin) => pin.server === server && pin.tool === tool)
    return appsOf(place)
      .filter(isPinned)
      .sort((one, other) => at(one) - at(other))
  })
  const counts = new Map<string, Map<Place, number>>()
  for (const { title, place } of all) {
    const byPlace = counts.get(title)
    if (byPlace) byPlace.set(place, (byPlace.get(place) ?? 0) + 1)
    else counts.set(title, new Map([[place, 1]]))
  }
  return all.map((one) => {
    const byPlace = counts.get(one.title)!
    if (byPlace.get(one.place)! > 1) return { ...one, detail: one.server }
    return byPlace.size > 1 ? { ...one, detail: one.place.name } : one
  })
}

/** A computer that has gone away keeps its old entries until it returns. */
export function refreshed(row: Offered[], now: Offered[]): Offered[] {
  const byKey = new Map<string, Offered>()
  for (let i = now.length - 1; i >= 0; i--) byKey.set(keyOf(now[i]!), now[i]!)
  return row.map((one) => byKey.get(keyOf(one)) ?? one)
}
