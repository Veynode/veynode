import { type QueryClient, queryOptions, useQueryClient } from "@tanstack/react-query"
import { BROWSES_SINCE, type DiskFolder, type DiskFound, type DiskPlaces, TRASH_SINCE } from "@veynode/protocol"
import { useEffect, useState } from "react"

import { type Place, placeKey } from "../../../data/nodes"
import { parentOf } from "./where"

export const canBrowse = ({ view }: Place): boolean => view.status === "online" && view.protocol >= BROWSES_SINCE

/** Where to look first on a computer, and its disks. Asked again, it is sent once one has come or gone. */
export const placesQuery = (place: Place) =>
  queryOptions({
    queryKey: ["disk-places", placeKey(place)],
    queryFn: async ({ client, queryKey }): Promise<DiskPlaces> => {
      const before = client.getQueryData<DiskPlaces>(queryKey)
      return (await place.node.request("disk/places", { known: before?.version })) ?? before!
    },
    enabled: canBrowse(place),
  })

/** Whether the Trash of that computer can be looked into. */
export const canSeeTrash = (place: Place): boolean => canBrowse(place) && place.view.protocol >= TRASH_SINCE

export const trashQuery = (place: Place) =>
  queryOptions({
    queryKey: ["disk-trash", placeKey(place)],
    queryFn: () => place.node.request("disk/trashed", {}),
    enabled: canSeeTrash(place),
    // Other programs throw things away too.
    staleTime: 0,
    refetchOnWindowFocus: true,
  })

/** Where the disks of a computer begin, as far as a page with files knows them by now. */
export function disksOf(place: Place): string[] {
  const { queryKey } = placesQuery(place)
  const known = [...clients].map((client) => client.getQueryData(queryKey)).find((one) => one !== undefined)
  return known?.disks.map(({ path }) => path) ?? []
}

/** What is in a folder of a computer. Asked again, it is sent once it has changed. */
export const diskQuery = (place: Place, path: string) =>
  queryOptions({
    queryKey: ["disk", placeKey(place), path],
    queryFn: async ({ client, queryKey }): Promise<DiskFolder> => {
      const before = client.getQueryData<DiskFolder>(queryKey)
      return (await place.node.request("disk/list", { path, known: before?.version })) ?? before!
    },
    enabled: canBrowse(place),
  })

/** Those of the pages with files on them. */
const clients = new Set<QueryClient>()
export function useShowsNow(): void {
  const client = useQueryClient()
  useEffect(() => {
    clients.add(client)
    return () => void clients.delete(client)
  }, [client])
}

/**
 * The person has just changed something at these paths, and sees it at once: the computer tells of changes too, but
 * rests a few seconds between them. Without a known version it answers right away.
 */
export async function showNow(place: Place, paths: string[]): Promise<void> {
  const folders = new Set(paths.map((path) => parentOf(path) ?? path))
  await Promise.all(
    [...clients].flatMap((client) =>
      [...folders].map(async (path) => {
        const { queryKey } = diskQuery(place, path)
        if (!client.getQueryData(queryKey)) return
        // What fails here is told when the page asks the next time.
        const now = await place.node.request("disk/list", { path }).catch(() => null)
        if (now) client.setQueryData(queryKey, now)
      }),
    ),
  )
}

/** What is in a file, as it was when its folder was listed. `most`: a picture of it will do, no larger than so many px. */
export const lookQuery = (place: Place, path: string, changed: number, most?: number) =>
  queryOptions({
    queryKey: ["disk-look", placeKey(place), path, changed, most ?? null],
    queryFn: () =>
      place.node.request("disk/look", { path, ...(most !== undefined && { within: { width: most, height: most } }) }),
    enabled: canBrowse(place),
    staleTime: Number.POSITIVE_INFINITY,
  })

/** Who goes on to the next one sooner than this has not looked at it, and it does not have to come. */
const STAYS_MS = 120
export function useStays(path: string): boolean {
  const [at, setAt] = useState<string>()
  useEffect(() => {
    const timer = setTimeout(() => setAt(path), STAYS_MS)
    return () => clearTimeout(timer)
  }, [path])
  return at === path
}

export const aboutQuery = (place: Place | undefined, path: string) =>
  queryOptions({
    queryKey: ["disk-about", place && placeKey(place), path],
    queryFn: () => place!.node.request("disk/about", { path }),
    enabled: place !== undefined && canBrowse(place),
  })

/** What was found until now is there while that computer still looks. */
export const diskFindQuery = (place: Place, text: string) =>
  queryOptions({
    queryKey: ["disk-find", placeKey(place), text],
    queryFn: async ({ client, queryKey, signal }): Promise<DiskFound> => {
      let now = await place.node.request("disk/find", { text })
      // The person may have typed on, or closed the search.
      while (now.goesOn && !signal.aborted) {
        client.setQueryData(queryKey, now)
        // oxlint-disable-next-line no-await-in-loop
        now = await place.node.request("disk/find", { text, again: true })
      }
      return now
    },
    enabled: canBrowse(place) && text !== "",
  })
