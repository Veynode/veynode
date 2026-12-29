import { LOCALHOSTS_SINCE } from "@veynode/protocol"
import { useEffect, useState } from "react"

import { useNodes } from "../data/node"
import type { NodeStore } from "../data/node"
import type { Place } from "../data/nodes"
import { isSameComputer } from "./same-computer"

/** What each answered to a page of a gateway. It stays so while the page is open. */
const asked = new Map<NodeStore, Promise<boolean>>()

/** Whether this one could be asked: it says what windows it has only where agents may use its apps. */
const canTell = ({ view }: Place) =>
  view.status === "online" && view.protocol >= LOCALHOSTS_SINCE && view.config.computerUse && view.system !== undefined

function isIt({ node, view }: Place): Promise<boolean> {
  const known = asked.get(node)
  if (known) return known
  const asks = isSameComputer(view.system!, () => node.request("desktop/windows", {}))
  asked.set(node, asks)
  return asks
}

/**
 * The computer the person sits at, if Veynode runs there. The page of a gateway does not come from it, so the computers
 * are asked which of them has its window, and only once that `isWanted`. Undefined on a phone, and until it is known.
 */
export function useHere(isWanted: boolean): Place | undefined {
  const { places } = useNodes()
  const [found, setFound] = useState<NodeStore>()
  const own = places.find(({ isHere }) => isHere)
  const toAsk = isWanted && !own && !found ? places.filter(canTell) : []
  const which = toAsk.map(({ id }) => id).join()
  useEffect(() => {
    let isOver = false
    for (const place of toAsk) void isIt(place).then((is) => is && !isOver && setFound(place.node))
    return () => {
      isOver = true
    }
    // oxlint-disable-next-line react/exhaustive-deps -- these are other ones only when their ids are
  }, [which])
  return own ?? places.find(({ node }) => node === found)
}
