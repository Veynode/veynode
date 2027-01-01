import { useQueries, useQuery } from "@tanstack/react-query"
import { atom, useAtom, useAtomValue } from "jotai"
import { use, useMemo } from "react"

import { type Place, placeKey } from "../../../data/nodes"
import { useFollowed } from "../queries"
import { diskQuery } from "./queries"
import { layoutAtom } from "./layout"
import { DiskTabContext } from "./OpenPicture"
import { orderedBy, parentOf, rowsOf } from "./where"

/** How a tab shows its files: the one this is in, unless it is named. */
export function useLayout(tab?: string) {
  const around = use(DiskTabContext)
  return useAtom(layoutAtom(tab ?? around))
}

/** The folders that are opened in place in a list, in each tab, for as long as the page is there. */
export const openedAtom = atom<ReadonlySet<string>>(new Set<string>())
export const openedKey = (tab: string, on: string, path: string) => `${tab}\n${on}\n${path}`

/** What is in a folder, as the person wants to see it: for a dialog, as the page under it asks for news of it. */
export function useListed(place: Place, path: string, tab?: string, news?: ReturnType<typeof useFollowed>) {
  const around = use(DiskTabContext)
  const inTab = tab ?? around
  const [{ view, order, showsHidden, foldersFirst }] = useLayout(inTab)
  const isList = view === "list"
  const opened = useAtomValue(openedAtom)
  const { data, error } = useQuery({ ...diskQuery(place, path), ...news })
  const on = placeKey(place)
  const open = useMemo(() => {
    if (!isList) return []
    const before = openedKey(inTab, on, "")
    const isShown = (one: string | undefined): boolean =>
      one === path || (one !== undefined && opened.has(before + one) && isShown(parentOf(one)))
    return [...opened]
      .filter((key) => key.startsWith(before))
      .map((key) => key.slice(before.length))
      .filter((one) => one !== path && isShown(one))
  }, [isList, opened, inTab, on, path])
  const inside = useQueries({
    queries: open.map((one) => ({ ...diskQuery(place, one), ...news })),
    combine: (all) => all.map((one) => one.data),
  })
  const sort = useMemo(() => orderedBy(order, { showsHidden, foldersFirst }), [order, showsHidden, foldersFirst])
  const entries = useMemo(() => {
    const all = new Map([[path, data], ...open.map((one, i) => [one, inside[i]] as const)])
    return rowsOf(path, (folder) => {
      const listed = all.get(folder)
      return listed && sort(listed.entries)
    })
  }, [path, data, open, inside, sort])
  const names = useMemo(() => entries.map(({ name }) => name), [entries])
  return { data, error, entries, names }
}

/** The same in a page, which hears of each change. */
export const useShown = (place: Place, path: string) => useListed(place, path, undefined, useFollowed())
