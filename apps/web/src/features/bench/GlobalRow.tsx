import { Sticker } from "@veynode/ui"
import { useRef } from "react"

import { NavRow } from "../../shell/NavRow"
import { tell } from "../../shell/tell"
import { isIn, useDropZone } from "./carry"
import { canTake, globalOf, sendTab } from "./send-tab"
import { useGlobalCount, useGlobalHref } from "./global-tabs"
import { paramOf } from "./tab-menu"
import { takeHere, useIsHere } from "./window-tabs"

/** The row of the list that leads to the tabs that belong to no chat. A chat's tab can be dragged to it. */
export function GlobalRow() {
  const row = useRef<HTMLLIElement>(null)
  const count = useGlobalCount()
  const isHere = useIsHere()
  useDropZone("global", (held, at) => {
    const box = row.current?.getBoundingClientRect()
    if (!box || !isIn(at, box)) return undefined
    const { sessionId, tab } = held
    const to = globalOf(sessionId, tab)
    const key = paramOf(sessionId, tab.id)
    /** It is there already, and another window shows it. */
    const isAway = to === sessionId && !isHere(key)
    if (to === undefined || !(isAway || canTake(sessionId, tab, to))) return null
    return {
      key: "global",
      look: "row",
      box,
      leaves: true,
      land: () => {
        if (isAway) takeHere(key)
        else void sendTab(sessionId, tab, to).then((id) => takeHere(paramOf(to, id)), tell)
      },
    }
  })
  return (
    <NavRow
      ref={row}
      page="/tabs"
      to={useGlobalHref()()}
      icon={<Sticker kind="tabs" size={24} />}
      label="Tabs"
      count={count}
    />
  )
}
