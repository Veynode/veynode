import { type Mark, marksOf } from "../files/tree"
import type { GitStatus } from "../use-git"
import { childOf } from "./where"

/**
 * What Git says of the files of the repository that a chat works in, by their whole paths: a tab with files goes above
 * the folder of the chat too.
 */
export function marksAt(git: Pick<GitStatus, "folder" | "uncommitted"> | null, cwd: string): ReadonlyMap<string, Mark> {
  if (!git) return new Map()
  const { folder, uncommitted } = git
  // A link may lead into the repository. Then only what is in the folder itself has a path from here.
  const isBelow = folder === "" || `${cwd}/`.endsWith(`/${folder}`)
  const top = isBelow && folder !== "" ? cwd.slice(0, -folder.length) : cwd
  const marks = marksOf(uncommitted.files, isBelow ? "" : folder)
  return new Map([...marks].map(([path, mark]) => [childOf(top, path), mark]))
}
