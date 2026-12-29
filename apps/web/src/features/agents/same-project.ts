import { type QueryClient, queryOptions } from "@tanstack/react-query"
import { type Params, SAME_PROJECT_SINCE } from "@veynode/protocol"

import { type Place, placeKey } from "../../data/nodes"

/** Who goes through their computers asks the first one once. */
const KEPT_MS = 5 * 60_000
/** Until then the page shows the folder of the other computer. */
const WAIT_MS = 4000

export const projectQuery = (place: Place, path: string) =>
  queryOptions({
    queryKey: ["project", placeKey(place), path],
    queryFn: () => place.node.request("folder/project", { path }),
    staleTime: KEPT_MS,
  })

export const sameQuery = (place: Place, project: Params<"folder/same">) =>
  queryOptions({
    queryKey: ["same-project", placeKey(place), project],
    queryFn: () => place.node.request("folder/same", project),
  })

/** Whether two computers can say that they have the same project. */
export const canCompare = (from: Place | undefined, to: Place): from is Place =>
  [from, to].every((place) => place !== undefined && place.view.protocol >= SAME_PROJECT_SINCE)

/** The folder of `to` with the project that is in this folder of `from`. Undefined: there is none, or it took too long. */
export async function sameFolder(queries: QueryClient, from: Place, path: string, to: Place) {
  const ask = async () => {
    const project = await queries.fetchQuery(projectQuery(from, path))
    return project ? ((await queries.fetchQuery(sameQuery(to, project))) ?? undefined) : undefined
  }
  const late = new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), WAIT_MS))
  return await Promise.race([ask(), late]).catch(() => undefined)
}
