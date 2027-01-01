import { useState } from "react"

import { nodes, useOfNodes } from "../../../data/node"
import { type Place, placeKey } from "../../../data/nodes"
import { useOnlyControlled } from "../../../shell/account"

/** Where the first chat can start, while no computer has ever had one: the one the person sits at, if it can. */
export function useNewcomer(places: Place[], isSettled: boolean): Place | undefined {
  const isControlled = useOnlyControlled()
  const [kept, setKept] = useState<string>()
  // Its connection may break for a moment.
  const last = places.find(
    (place) => placeKey(place) === kept && (place.reach === "lapse" || place.reach === "reconnecting"),
  )
  const ready = places.filter(({ view }) => view.understood && view.status === "online")
  const isNew = useOfNodes(() => nodes.view().sessions.length === 0)
  // It stays until the page is left: a row that brings an earlier chat here goes to it once it has come.
  const first =
    !isSettled || isControlled
      ? undefined
      : (last ??
        ready.find((place) => placeKey(place) === kept) ??
        (isNew ? (ready.find(({ isHere }) => isHere) ?? ready[0]) : undefined))
  const key = first && placeKey(first)
  if (key !== kept) setKept(key)
  return first
}
