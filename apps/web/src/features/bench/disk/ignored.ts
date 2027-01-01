import { keepPreviousData, useQuery } from "@tanstack/react-query"
import type { FileListing, Session } from "@veynode/protocol"
import { useMemo } from "react"

import { listingQuery, useFollowed } from "../queries"
import { childOf } from "./where"

/** These folders as `file/list` calls them: from that of the chat on. It knows no others. */
export function foldersIn(cwd: string, folders: readonly string[]): string[] {
  const start = childOf(cwd, "")
  return [
    ...new Set(
      folders.flatMap((path) => (path === cwd ? [""] : path.startsWith(start) ? [path.slice(start.length)] : [])),
    ),
  ].sort()
}

/** What Git does not keep, by whole paths. */
export const ignoredIn = (cwd: string, { folders }: FileListing): ReadonlySet<string> =>
  new Set(
    folders.flatMap(({ path, entries }) =>
      entries.flatMap(({ name, ignored }) => (ignored ? [childOf(path === "" ? cwd : childOf(cwd, path), name)] : [])),
    ),
  )

const NONE: ReadonlySet<string> = new Set()

/** Of what is in these folders of a chat's project, while they are seen. */
export function useIgnored({ id, cwd }: Session, seen: readonly string[]): ReadonlySet<string> {
  const folders = useMemo(() => foldersIn(cwd, seen), [cwd, seen])
  const { data } = useQuery({
    ...listingQuery(id, folders),
    ...useFollowed(),
    enabled: folders.length > 0,
    placeholderData: keepPreviousData,
  })
  return useMemo(() => (data ? ignoredIn(cwd, data) : NONE), [cwd, data])
}
