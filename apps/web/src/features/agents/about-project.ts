import { queryOptions } from "@tanstack/react-query"
import { type ProjectAbout, SETS_UP_SINCE } from "@veynode/protocol"
import { getDefaultStore } from "jotai"

import { type Place, placeKey } from "../../data/nodes"
import { savedAtom } from "../../shell/use-saved"

/** What it says of the changes and the size may be as old. */
const FRESH_MS = 20_000
const MOST_KEPT = 100

/** What the other computers of the account know it by, also while it is away. */
export const deviceOf = ({ device, id }: Place): string | undefined => device ?? id

/** Whether it speaks this version. One that was away since this page is open has not said: what is known of it tells then. */
export const speaks = ({ view }: Place, since: number): boolean =>
  view.protocol >= since || (view.protocol === 0 && view.status !== "online")

/** Whether it can say what there is of a project now. */
export const canTell = ({ view }: Place): boolean => view.status === "online" && view.protocol >= SETS_UP_SINCE

/**
 * Whether a computer can get a project from another one, which may be away: then it comes once that is back. One that is
 * only controlled knows no other computer.
 */
export const canSetUp = (from: Place, to: Place): boolean =>
  deviceOf(from) !== undefined &&
  to.view.status === "online" &&
  !to.isControlled &&
  to.view.agents.length > 0 &&
  [from, to].every((place) => speaks(place, SETS_UP_SINCE))

/** The one of the two whose Veynode is too old for that, while the other could: once it is updated it goes. */
export const tooOldToSetUp = (from: Place, to: Place): Place | undefined =>
  to.isControlled ? undefined : [to, from].find((place) => !speaks(place, SETS_UP_SINCE))

type Known = { at: number; about: ProjectAbout }
const readKnown = (saved: unknown): Record<string, Known> => {
  if (typeof saved !== "object" || saved === null) return {}
  const isKnown = ([, one]: [string, Partial<Known> | null]) =>
    typeof one?.at === "number" && Array.isArray(one.about?.roots) && Array.isArray(one.about.env)
  return Object.fromEntries(Object.entries(saved as Record<string, Known>).filter(isKnown))
}
/** So that a project can be named, and asked for, while the only computer that has it is away. */
const knownAtom = savedAtom("projects-known", readKnown)
const keyOf = (place: Place, path: string) => `${placeKey(place)} ${path}`

/** How a project was when its computer was asked last. */
export const knownAbout = (place: Place, path: string): ProjectAbout | undefined =>
  getDefaultStore().get(knownAtom)[keyOf(place, path)]?.about

/** What there is to say of the project in a folder, before it is brought to another computer. */
export const aboutQuery = (place: Place, path: string) =>
  queryOptions({
    queryKey: ["project-about", placeKey(place), path],
    queryFn: async () => {
      const about = await place.node.request("project/about", { path })
      const store = getDefaultStore()
      const { [keyOf(place, path)]: _, ...others } = store.get(knownAtom)
      const all = Object.entries(others).toSorted(([, a], [, b]) => b.at - a.at)
      if (about)
        store.set(knownAtom, {
          [keyOf(place, path)]: { at: Date.now(), about },
          ...Object.fromEntries(all.slice(0, MOST_KEPT)),
        })
      return about
    },
    staleTime: FRESH_MS,
  })
