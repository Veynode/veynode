import { queryOptions } from "@tanstack/react-query"
import { FILE_ACTIONS_SINCE } from "@veynode/protocol"
import { toast } from "@veynode/ui"

import { type Place, placeKey } from "../../../data/nodes"
import { tell } from "../../../shell/tell"
import { canBrowse, showNow } from "./queries"
import { nameOf, thingsOf } from "./where"

/** Whether that computer opens files with its apps, packs them, and keeps favorites. */
export const canActOn = (place: Place): boolean => canBrowse(place) && place.view.protocol >= FILE_ACTIONS_SINCE

export const appsQuery = (place: Place, path: string) =>
  queryOptions({
    queryKey: ["disk-apps", placeKey(place), path],
    queryFn: () => place.node.request("disk/apps", { path }),
    enabled: canActOn(place),
    staleTime: 60_000,
  })

export const openWith = (place: Place, path: string, app?: string): void =>
  void place.node.request("disk/open", { path, ...(app !== undefined && { app }) }).catch(tell)

/** Says that it goes on, as it may for minutes, and gives where the new one is. */
async function packing(title: string, sticker: "archive" | "folder", work: () => Promise<string>) {
  const end = toast.busy(title, { sticker })
  try {
    return await work()
  } catch (error) {
    tell(error as Error)
    return undefined
  } finally {
    end()
  }
}

export async function compress(place: Place, paths: string[]): Promise<string | undefined> {
  const made = await packing(`Compressing ${thingsOf(paths)}`, "archive", () =>
    place.node.request("disk/compress", { paths }),
  )
  if (made !== undefined) await showNow(place, [made])
  return made
}

export async function extract(place: Place, path: string): Promise<string | undefined> {
  const made = await packing(`Extracting ${nameOf(path)}`, "folder", () => place.node.request("disk/extract", { path }))
  if (made !== undefined) await showNow(place, [made])
  return made
}

/** The folders a computer keeps at hand, after this one was added to them or taken away. */
export function setFavorite(place: Place, path: string, is: boolean): void {
  const others = place.view.config.favorites.filter((one) => one !== path)
  void place.node.request("config/set", { favorites: is ? [...others, path] : others }).catch(tell)
}
