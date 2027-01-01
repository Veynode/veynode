import { keepPreviousData, useQueries } from "@tanstack/react-query"
import type { DiskFound } from "@veynode/protocol"
import { useMemo } from "react"

import { type Place, placeKey } from "../../../data/nodes"
import { canBrowse, diskFindQuery } from "./queries"

export type FoundFile = { id: string; place: Place; path: string; folder: boolean }

/** Keep the data shared between renders even though useQueries returns a fresh array. */
function results(all: { data: DiskFound | undefined; isFetching: boolean; isError: boolean }[]) {
  return all.map(({ data, isFetching, isError }) => ({ data, isFetching, isError }))
}

/** At each rank, the computers in their original order. */
export function filesByRank(able: Place[], all: { data: DiskFound | undefined }[]): FoundFile[] {
  const files: FoundFile[] = []
  const lists = new Set(
    all.flatMap(({ data }, i) => (data?.found.length ? [{ place: able[i]!, found: data.found }] : [])),
  )
  for (let rank = 0; lists.size; rank++) {
    for (const list of lists) {
      const { place, found } = list
      const { path, folder } = found[rank]!
      files.push({ id: `${placeKey(place)} ${path}`, place, path, folder: folder === true })
      if (rank + 1 === found.length) lists.delete(list)
    }
  }
  return files
}

/** What has these words in its name on any of these computers, the best of each first. Those that do not answer are `failed`. */
export function useFoundFiles(places: Place[], words: string) {
  const able = useMemo(() => places.filter(canBrowse), [places])
  const all = useQueries({
    combine: results,
    queries: able.map((place) => ({ ...diskFindQuery(place, words), placeholderData: keepPreviousData })),
  })
  const empty = words === ""
  const found = useMemo(() => (empty ? [] : filesByRank(able, all)), [empty, able, all])
  return {
    able,
    found,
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
  const near: FoundFile[] = []
  const far: FoundFile[] = []
  for (const one of found) {
    if (seen.has(one.id)) continue
    seen.add(one.id)
    const group = isNear(one) ? near : far
    group.push(one)
  }
  return { near, far }
}

/** What the person does not see in what was found. */
export const notesOnFiles = ({ failed, cut, more }: { failed: Place[]; cut: Place[]; more: boolean }): string[] => [
  ...(more ? ["There are more files with this name. Another word finds fewer"] : []),
  ...cut.map(({ name }) => `Not all files on ${name} were searched`),
  ...failed.map(({ name }) => `The files on ${name} could not be searched`),
]
