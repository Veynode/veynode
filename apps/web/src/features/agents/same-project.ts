import { type QueryClient, queryOptions } from "@tanstack/react-query"
import { type Params, SAME_PROJECT_SINCE } from "@veynode/protocol"

import { type Place, placeKey } from "../../data/nodes"
import { knownAbout, speaks } from "./about-project"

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
  [from, to].every((place) => place !== undefined && speaks(place, SAME_PROJECT_SINCE))

/** Where a project is on another computer. Undefined: nobody could say, or it took too long. */
export type FoundThere = { is: "there"; cwd: string } | { is: "missing" } | undefined

/** Looks on `to` for the project that is in this folder of `from`. When that one is away it is as it was known last. */
export async function findProject(queries: QueryClient, from: Place, path: string, to: Place): Promise<FoundThere> {
  const ask = async (): Promise<FoundThere> => {
    const isOnline = from.view.status === "online"
    const project = isOnline ? await queries.fetchQuery(projectQuery(from, path)) : knownAbout(from, path)
    if (!project) return undefined
    const { roots, within, fromHome } = project
    const cwd = await queries.fetchQuery(sameQuery(to, { roots, within, fromHome }))
    return cwd === null ? { is: "missing" } : { is: "there", cwd }
  }
  const late = new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), WAIT_MS))
  return await Promise.race([ask(), late]).catch(() => undefined)
}
