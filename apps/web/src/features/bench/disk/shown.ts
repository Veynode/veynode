import { useQueries, useQuery } from "@tanstack/react-query"
import { atom, useAtomValue } from "jotai"
import { useMemo } from "react"

import { type Place, placeKey } from "../../../data/nodes"
import { oneOf, savedAtom } from "../../../shell/use-saved"
import { useFollowed } from "../queries"
import { diskQuery } from "./queries"
import { orderOf, parentOf, rowsOf, shownOf, VIEWS } from "./where"

export const showsHiddenAtom = savedAtom("disk-hidden", (saved) => saved === true)
export const foldersFirstAtom = savedAtom("disk-folders-first", (saved) => saved !== false)
export const orderAtom = savedAtom("disk-order", orderOf)
export const viewAtom = savedAtom("disk-view", oneOf(VIEWS))

/** How wide a column is, in px, and how narrow and wide it may be made. */
export const COLUMN = { usual: 220, least: 140, most: 640 }
export const columnAtom = savedAtom("disk-column", (saved) =>
  typeof saved === "number" ? Math.min(COLUMN.most, Math.max(COLUMN.least, saved)) : COLUMN.usual,
)

/** The same for the places beside the folder, which keeps `rest` for itself. */
export const PLACES = { usual: 216, least: 160, most: 400, rest: 400 }
export const placesWideAtom = savedAtom("disk-places", (saved) =>
  typeof saved === "number" ? Math.min(PLACES.most, Math.max(PLACES.least, saved)) : PLACES.usual,
)

/** The folders that are opened in place in a list, on each computer, for as long as the page is there. */
export const openedAtom = atom<ReadonlySet<string>>(new Set<string>())
export const openedKey = (on: string, path: string) => `${on}\n${path}`

/** What is in a folder, as the person wants to see it: for a dialog, as the page under it asks for news of it. */
export function useListed(place: Place, path: string, news?: ReturnType<typeof useFollowed>) {
  const order = useAtomValue(orderAtom)
  const showsHidden = useAtomValue(showsHiddenAtom)
  const foldersFirst = useAtomValue(foldersFirstAtom)
  const isList = useAtomValue(viewAtom) === "list"
  const opened = useAtomValue(openedAtom)
  const { data, error } = useQuery({ ...diskQuery(place, path), ...news })
  const on = placeKey(place)
  const open = useMemo(() => {
    if (!isList) return []
    const before = openedKey(on, "")
    const isShown = (one: string | undefined): boolean =>
      one === path || (one !== undefined && opened.has(before + one) && isShown(parentOf(one)))
    return [...opened]
      .filter((key) => key.startsWith(before))
      .map((key) => key.slice(before.length))
      .filter((one) => one !== path && isShown(one))
  }, [isList, opened, on, path])
  const inside = useQueries({
    queries: open.map((one) => ({ ...diskQuery(place, one), ...news })),
    combine: (all) => all.map((one) => one.data),
  })
  const entries = useMemo(() => {
    const all = new Map([[path, data], ...open.map((one, i) => [one, inside[i]] as const)])
    return rowsOf(path, (folder) => {
      const listed = all.get(folder)
      return listed && shownOf(listed.entries, order, { showsHidden, foldersFirst })
    })
  }, [path, data, open, inside, order, showsHidden, foldersFirst])
  const names = useMemo(() => entries.map(({ name }) => name), [entries])
  return { data, error, entries, names }
}

/** The same in a page, which hears of each change. */
export const useShown = (place: Place, path: string) => useListed(place, path, useFollowed())
