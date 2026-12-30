import { keepPreviousData, useQueries } from "@tanstack/react-query"

import { type Place, placeKey } from "../../../data/nodes"
import { canBrowse, diskFindQuery } from "./queries"

export type FoundFile = { id: string; place: Place; path: string; folder: boolean }

/** What has these words in its name on any of these computers, the best of each first. Those that do not answer are `failed`. */
export function useFoundFiles(places: Place[], words: string) {
  const able = places.filter(canBrowse)
  const all = useQueries({
    queries: able.map((place) => ({ ...diskFindQuery(place, words), placeholderData: keepPreviousData })),
  })
  const found = all
    .flatMap(({ data }, i) => (data?.found ?? []).map((one, rank) => ({ ...one, rank, place: able[i]! })))
    .toSorted((a, b) => a.rank - b.rank)
    .map(({ place, path, folder }): FoundFile => ({
      id: `${placeKey(place)} ${path}`,
      place,
      path,
      folder: folder === true,
    }))
  return {
    able,
    found: words === "" ? [] : found,
    isLooking: all.some(({ isFetching }) => isFetching),
    failed: able.filter((_, i) => all[i]!.isError),
    /** On these there are more files than were looked at. */
    cut: able.filter((_, i) => all[i]!.data?.cut),
    more: all.some(({ data }) => data?.more),
  }
}

/** Those that are near, and all others, each only once. */
export function byNearness(found: FoundFile[], isNear: (one: FoundFile) => boolean) {
  const seen = new Set<string>()
  const each = found.filter(({ id }) => !seen.has(id) && seen.add(id))
  return { near: each.filter(isNear), far: each.filter((one) => !isNear(one)) }
}

/** What the person does not see in what was found. */
export const notesOnFiles = ({ failed, cut, more }: { failed: Place[]; cut: Place[]; more: boolean }): string[] => [
  ...(more ? ["There are more files with this name. Another word finds fewer"] : []),
  ...cut.map(({ name }) => `Not all files on ${name} were searched`),
  ...failed.map(({ name }) => `The files on ${name} could not be searched`),
]
