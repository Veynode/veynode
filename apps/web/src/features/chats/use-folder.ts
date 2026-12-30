import { useQueryClient } from "@tanstack/react-query"
import type { Session } from "@veynode/protocol"
import { useEffect, useEffectEvent, useRef, useState } from "react"

import { useNodes } from "../../data/node"
import { type Place, placeKey } from "../../data/nodes"
import { computerInWords, computerName, folderName } from "../agents/folder-name"
import { canSetUp, tooOldToSetUp } from "../agents/about-project"
import { beginWith, choose, folderThere, type Folders, found, goTo, missing, notFound } from "./project"
import { canCompare, findProject } from "../agents/same-project"

/** What was started last there, and not only to sign in to an agent or to install one. */
export const lastOf = (sessions: Session[]) =>
  sessions.find(({ signsInTo, installs }) => signsInTo === undefined && !installs)

export const folderOf = (session: Session | undefined) => (session?.noFolder ? undefined : session?.cwd)

export type ChosenFolder = {
  cwd: string | undefined
  /** While that computer is asked for the same project: the folder of the other one, which stands there until then. */
  standIn: { place: Place; path: string } | undefined
  /** The project is not on that computer: where it can come from. `standIn` is there then, too. */
  missing: { place: Place; path: string } | undefined
  /** It is not there and cannot be brought, as the Veynode of `old` does not know how: this is another folder. */
  outdated: { name: string; old: Place } | undefined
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
    const asked = { on, project }
    const isThere = from && project.cwd !== undefined ? findProject(queries, from, project.cwd, place) : undefined
    const said = Promise.resolve(isThere)
    asking.current = said.then((one) => (one?.is === "there" ? one.cwd : undefined))
    void said.then((one) =>
      setFolders((later) => {
        if (one?.is === "there") return found(later, asked, one.cwd)
        if (one && from && canSetUp(from, place)) return missing(later, asked)
        const isTooOld = one !== undefined && from !== undefined && tooOldToSetUp(from, place) !== undefined
        return notFound(later, asked, lastThere(), isTooOld)
      }),
    )
  })
  useEffect(() => {
    if (waits) ask()
  }, [waits, on, project])
  const elsewhere = waits || there.isMissing ? project.cwd : undefined
  const shown = elsewhere ?? there?.cwd
  const isMissing = there?.isMissing && from !== undefined && elsewhere !== undefined
  const old = there?.isTooOld && from ? tooOldToSetUp(from, place) : undefined
  return {
    cwd: there?.cwd,
    standIn: elsewhere === undefined ? undefined : { place: from ?? place, path: elsewhere },
    missing: isMissing ? { place: from, path: elsewhere } : undefined,
    outdated: old && { name: folderName(project.cwd ?? ""), old },
    id: [...(there?.other ? [on, there.cwd] : [project.on, project.cwd]), shown && folderName(shown)].join("\n"),
    choose: (cwd) => setFolders((later) => choose(later, cwd)),
    settled: async () => {
      if (there?.isMissing) throw new Error(`${folderName(shown ?? "")} is not on ${computerInWords(place)} yet`)
      if (there) return there.cwd
      const cwd = await asking.current
      if (cwd === undefined) throw new Error(`${folderName(shown ?? "")} was not found on ${computerName(place)}`)
      return cwd
    },
  }
}
