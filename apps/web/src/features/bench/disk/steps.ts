import { useMode, usePage, useStackState } from "@veynode/navigation/react"
import { useEffect, useEffectEvent, useRef } from "react"

import { useAppNavigator } from "../../../navigation"
import type { Spot } from "./where"

/** The folder a tab shows, in the address of its page. */
const PARAM = "folder"
const written = ({ on, path }: Spot) => `${on}|${path}`
const read = (text: string): Spot => {
  const cut = text.indexOf("|")
  return { on: text.slice(0, cut), path: text.slice(cut + 1) }
}

/**
 * On a phone each folder the tab goes to is a step inside its page: Back leads to the one before, by the button, a swipe
 * or the system's own, and only from the first one out of the page. `isGoing`: `spot` is not yet where it goes.
 */
export function useSteps(spot: Spot | undefined, isGoing: boolean, go: (to: Spot) => void): void {
  const navigator = useAppNavigator()
  const phone = useMode() === "stack"
  const { active } = usePage()
  const { search, overlays } = useStackState()
  const named = new URLSearchParams(search).get(PARAM) ?? undefined
  const shown = spot && written(spot)
  const before = useRef({ named, shown })
  // What a dialog led to is a step once that is gone.
  const isSeen = phone && active && overlays.length === 0
  const follow = useEffectEvent(() => {
    const was = before.current
    if (!isSeen || shown === undefined) return
    if (named !== was.named) {
      before.current = { ...was, named }
      // Not a step of this tab's own, whose folder is there already.
      if (named !== undefined && named !== shown) return go(read(named))
    }
    if (isGoing || shown === was.shown) return
    before.current = { named, shown }
    if (was.shown !== undefined && shown !== named) navigator.step({ [PARAM]: was.shown }, { [PARAM]: shown })
  })
  useEffect(() => follow(), [isSeen, named, shown, isGoing])
}
