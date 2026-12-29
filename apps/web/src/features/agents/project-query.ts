import { type QueryClient, queryOptions } from "@tanstack/react-query"
import { PROJECT_STATE_SINCE } from "@veynode/protocol"
import { getDefaultStore } from "jotai"

import { type Place, placeKey } from "../../data/nodes"
import { savedAtom } from "../../shell/use-saved"
import type { Seen } from "./project-state"
import { projectQuery, sameQuery } from "./same-project"

/** Who comes back to the page after so long may have worked elsewhere meanwhile. */
const FRESH_MS = 20_000
/** So many are remembered, each project on each computer. */
const MOST_KEPT = 200

/** How a project was on a computer when that was asked last, for as long as it is not connected. */
export type Known = { at: number; changes: number }
const readKnown = (saved: unknown): Record<string, Known> => {
  if (typeof saved !== "object" || saved === null) return {}
  const isKnown = ([, one]: [string, Partial<Known> | null]) =>
    typeof one?.at === "number" && typeof one.changes === "number"
  return Object.fromEntries(Object.entries(saved as Record<string, Known>).filter(isKnown))
}
const knownAtom = savedAtom("projects-seen", readKnown)
const knownKey = (key: string, roots: string[]) => `${key} ${roots[0]?.slice(0, 12)}`

function remember(roots: string[], all: Record<string, Seen>): void {
  const store = getDefaultStore()
  const at = Date.now()
  const now = Object.entries(all).map(
    ([key, { state }]) => [knownKey(key, roots), { at, changes: state.changes }] as const,
  )
  const known = Object.entries({ ...store.get(knownAtom), ...Object.fromEntries(now) })
  store.set(knownAtom, Object.fromEntries(known.toSorted(([, a], [, b]) => b.at - a.at).slice(0, MOST_KEPT)))
}

/**
 * `seen`: by `placeKey`. `absent`: those that do not have the project. Of any other computer nobody could say it in time.
 * `known`: how it was last on those that are not connected.
 */
export type OnComputers = { seen: Record<string, Seen>; absent: string[]; known: Record<string, Known> }

export const canSay = ({ view }: Place): boolean => view.status === "online" && view.protocol >= PROJECT_STATE_SINCE

/** Undefined when it fails, or takes longer than that. */
async function within<T>(ms: number, what: Promise<T>): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<undefined>((resolve) => (timer = setTimeout(() => resolve(undefined), ms)))
  return await Promise.race([what.catch(() => undefined), late]).finally(() => clearTimeout(timer))
}

async function look(
  queries: QueryClient,
  { places, here, path, ms }: { places: Place[]; here: Place; path: string; ms: number },
): Promise<OnComputers | null> {
  const project = await within(ms, queries.fetchQuery(projectQuery(here, path)))
  if (project === undefined) throw new Error("It took too long to look at this project")
  if (project === null) return null
  const absent: string[] = []
  const stateAt = async (place: Place) => {
    const folder = place === here ? path : await queries.fetchQuery(sameQuery(place, project))
    const state = folder === null ? null : await place.node.request("folder/state", { path: folder })
    if (state === null || folder === null) return void absent.push(placeKey(place))
    return { place, folder, state }
  }
  const asked = await Promise.all(places.filter(canSay).map((place) => within(ms, stateAt(place))))
  const found = asked.filter((one) => one !== undefined)
  const seen = await Promise.all(
    found.map(async ({ place, folder, state }) => {
      const others = found.filter((one) => one.place !== place)
      const asks = { path: folder, head: state.head, others: others.map((one) => one.state) }
      const said = others.length === 0 ? [] : ((await within(ms, place.node.request("folder/compare", asks))) ?? [])
      const to = Object.fromEntries(others.map((one, i) => [placeKey(one.place), said[i] ?? {}]))
      return [placeKey(place), { state, to }] as const
    }),
  )
  const all = Object.fromEntries(seen)
  remember(project.roots, all)
  const known = getDefaultStore().get(knownAtom)
  const away = places.flatMap((place) => {
    const last = place.view.status === "online" ? undefined : known[knownKey(placeKey(place), project.roots)]
    return last ? [[placeKey(place), last] as const] : []
  })
  return { seen: all, absent, known: Object.fromEntries(away) }
}

export const PROJECT_STATE = "project-state"

/**
 * How far the project in this folder of `here` is on each computer. Only for as long as somebody looks at it. `ms`: how
 * long each is waited for. Null: it is in no Git repository, or in one without a commit.
 */
export const onComputersQuery = (places: Place[], here: Place, path: string, ms: number) => {
  const about = [PROJECT_STATE, placeKey(here), path, ms]
  return queryOptions({
    queryKey: [...about, places.map((place) => `${placeKey(place)} ${canSay(place)}`)],
    queryFn: ({ client }) => look(client, { places, here, path, ms }),
    staleTime: FRESH_MS,
    gcTime: 0,
    refetchOnWindowFocus: true,
    // One comes or goes meanwhile: what the others said still stands.
    placeholderData: (last, from) => (about.every((part, i) => from?.queryKey[i] === part) ? last : undefined),
  })
}
