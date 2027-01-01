import { useCallback, useSyncExternalStore } from "react"
import type { Session } from "@veynode/protocol"

import { nodes, useNodes } from "../../data/node"
import type { Place } from "../../data/nodes"

/** A folder's own name, as people call it. */
export const folderName = (path: string) => path.split(/[/\\]/).findLast(Boolean) ?? path

export const NO_FOLDER = "No folder"

/** A computer, as the lists call it. */
export const computerName = ({ isHere, name }: Place) => (isHere ? "This computer" : name)
/** The same within a sentence. */
export const computerInWords = ({ isHere, name }: Place) => (isHere ? "this computer" : name)

function whereOf(places: Place[], { id, cwd, noFolder }: Session): string {
  const place = places.find(({ node }) => node.has(id))
  return [noFolder ? "" : folderName(cwd), place?.id === undefined ? "" : place.name].filter(Boolean).join(" · ")
}

/** A single card only needs to hear when its label changes. */
export function useSessionWhere(session: Session): string {
  const read = () => whereOf(nodes.view().places, session)
  return useSyncExternalStore(nodes.subscribe, read, read)
}

/** Where a session works, in a word or two: its folder if it has one, and the computer if that is another one. */
export function useWhere(): (session: Session) => string {
  const { places } = useNodes()
  return useCallback((session: Session) => whereOf(places, session), [places])
}

/** What the menus of a folder call the card with its project on each computer. */
export const ON_COMPUTERS = "On your computers"
