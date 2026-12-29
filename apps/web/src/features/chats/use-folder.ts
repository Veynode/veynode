import { useQueryClient } from "@tanstack/react-query"
import type { Session } from "@veynode/protocol"
import { useEffect, useEffectEvent, useRef, useState } from "react"

import { useNodes } from "../../data/node"
import { type Place, placeKey } from "../../data/nodes"
import { computerName, folderName } from "../agents/folder-name"
import { beginWith, choose, folderThere, type Folders, found, goTo, notFound } from "./project"
import { canCompare, sameFolder } from "../agents/same-project"

/** What was started last there, and not only to sign in to an agent or to install one. */
export const lastOf = (sessions: Session[]) =>
  sessions.find(({ signsInTo, installs }) => signsInTo === undefined && !installs)

export const folderOf = (session: Session | undefined) => (session?.noFolder ? undefined : session?.cwd)

export type ChosenFolder = {
  cwd: string | undefined
  /** While that computer is asked for the same project: the folder of the other one, which stands there until then. */
  standIn: { place: Place; path: string } | undefined
  /** The same for the same project, whatever its path is on each computer. */
  id: string
  choose: (cwd: string | undefined) => void
  /** The one to start in, once that is known. Rejected when it would be another one than what the person saw. */
  settled: () => Promise<string | undefined>
}

/**
 * The folder a new chat begins in. On another computer it is the same project, if that has it, or else the one it had
 * there on this page, or its last one.
 */
export function useFolder(place: Place, first: () => string | undefined): ChosenFolder {
  const queries = useQueryClient()
  const { places } = useNodes()
  const on = placeKey(place)
  const [folders, setFolders] = useState(() => beginWith(on, first()))
  const lastThere = () => folderOf(lastOf(place.view.sessions))
  const placeOf = ({ project }: Folders) => places.find((one) => placeKey(one) === project.on)
  let now = folders
  if (folders.on !== on) {
    now = goTo(folders, on)
    if (!canCompare(placeOf(now), place)) now = notFound(now, now, lastThere())
    setFolders(now)
  }
  const { project } = now
  const there = folderThere(now)
  const waits = there === undefined
  const from = placeOf(now)
  const asking = useRef<Promise<string | undefined>>(undefined)
  const ask = useEffectEvent(() => {
    const isThere = from && project.cwd !== undefined ? sameFolder(queries, from, project.cwd, place) : undefined
    asking.current = Promise.resolve(isThere)
    void asking.current.then((cwd) =>
      setFolders((later) =>
        cwd === undefined ? notFound(later, { on, project }, lastThere()) : found(later, { on, project }, cwd),
      ),
    )
  })
  useEffect(() => {
    if (waits) ask()
  }, [waits, on, project])
  const shown = waits ? project.cwd : there.cwd
  return {
    cwd: there?.cwd,
    standIn: waits && project.cwd !== undefined ? { place: from ?? place, path: project.cwd } : undefined,
    id: [...(there?.other ? [on, there.cwd] : [project.on, project.cwd]), shown && folderName(shown)].join("\n"),
    choose: (cwd) => setFolders((later) => choose(later, cwd)),
    settled: async () => {
      if (there) return there.cwd
      const cwd = await asking.current
      if (cwd === undefined) throw new Error(`${folderName(shown ?? "")} was not found on ${computerName(place)}`)
      return cwd
    },
  }
}
