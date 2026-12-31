import { useCallback, useEffect, useState } from "react"

import type { GitStatus, PullState } from "../git"
import { ask, seen } from "./store"

/** While checks run, or GitHub has not made up its mind. */
const SOON_MS = 10_000
const LATER_MS = 60_000

/** The last answer for each branch, so that the card is there at once when the person comes back to these files. */
const known = new Map<string, PullState>()

const isMoving = (state: PullState | undefined) =>
  state?.kind === "pull" &&
  !state.pull.merged &&
  (state.pull.merge === "unknown" || state.pull.checks.some((check) => check.state === "running"))

/**
 * Asks about the branch's pull request while the page is seen: GitHub tells of no news by itself. `again` asks at once,
 * as after something that was done to it.
 */
export function usePull({ top, branch, commit, ahead, upstream }: GitStatus) {
  const key = `${top} ${branch}`
  const [state, setState] = useState(() => known.get(key))
  const [asked, setAsked] = useState(0)

  useEffect(() => {
    let gone = false
    let timer: ReturnType<typeof setTimeout> | undefined
    setState(known.get(key))
    const look = async () => {
      await seen()
      if (gone) return
      // Without a network what is known stays.
      const next = await ask<PullState>("pull_request").catch(() => known.get(key))
      if (gone) return
      if (next) known.set(key, next)
      setState(next)
      timer = setTimeout(look, isMoving(next) ? SOON_MS : LATER_MS)
    }
    void look()
    return () => {
      gone = true
      clearTimeout(timer)
    }
    // A commit or a push makes it another one.
  }, [key, commit, ahead, upstream, asked])

  return [state, useCallback(() => setAsked((times) => times + 1), [])] as const
}
