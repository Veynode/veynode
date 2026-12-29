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
  }
}
