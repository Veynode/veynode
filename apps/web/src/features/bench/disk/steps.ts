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

/** By tab, the folders its page has gone through: the address of the page is another tab's once that is in front. */
const walked = new Map<string, string[]>()
const MOST = 20
/** The folder that is shown now is one more of them, or one that the person came through and has gone back to. */
export function walk(all: string[], shown: string, isBack: boolean): string[] {
  const at = isBack ? all.lastIndexOf(shown) : all.at(-2) === shown ? all.length - 2 : -1
  if (all.at(-1) === shown) return all
  return at === -1 ? [...all, shown].slice(-MOST) : all.slice(0, at + 1)
}

/**
 * On a phone each folder the tab goes to is a step inside its page: Back leads to the one before, by a swipe or the
 * system's own, and only from the first one out of the page, also after another tab was in front. The button in the bar
 * leaves the page at once, and whoever comes to it anew begins with the folder that is there.
 * `isGoing`: `spot` is not yet where it goes.
 */
export function useSteps(tab: string, spot: Spot | undefined, isGoing: boolean, go: (to: Spot) => void): void {
  const navigator = useAppNavigator()
  const phone = useMode() === "stack"
  const { active } = usePage()
  const { search, overlays, transition } = useStackState()
  const named = new URLSearchParams(search).get(PARAM) ?? undefined
  const shown = spot && written(spot)
  const before = useRef({ named, shown })
  // What a dialog led to is a step once that is gone.
  const isSeen = phone && active && overlays.length === 0
  const follow = useEffectEvent(() => {
    const was = before.current
    if (!isSeen || shown === undefined) return
    // Come to with its page, and nothing was done in it yet.
    const isNew = named === undefined && transition.kind !== "none" && (was.shown === undefined || was.shown === shown)
    const all = (!isNew && walked.get(tab)) || []
    // It is in front again.
    if (named === undefined && all.length > 1 && all.at(-1) === shown) {
      before.current = { named: shown, shown }
      return all.slice(1).forEach((to, i) => navigator.step({ [PARAM]: all[i]! }, { [PARAM]: to }))
    }
    if (named !== was.named) {
      before.current = { ...was, named }
      // Not a step of this tab's own, whose folder is there already.
      if (named !== undefined && named !== shown) return go(read(named))
    }
    if (isGoing) return
    walked.set(tab, walk(all, shown, shown === named))
    if (shown === was.shown) return
    before.current = { named, shown }
    if (was.shown !== undefined && shown !== named) navigator.step({ [PARAM]: was.shown }, { [PARAM]: shown })
  })
  useEffect(() => follow(), [isSeen, named, shown, isGoing])
}
