/** Whether two lists have the same things in the same order, for what makes one anew each time. */
export const sameList = (a: readonly unknown[], b: readonly unknown[]): boolean =>
  a === b || (a.length === b.length && a.every((one, i) => one === b[i]))

type Listener = () => void
type Subscribe = (listener: Listener) => () => void

/** One frame of most screens. */
const FRAME_MS = 16

/**
 * Passes on at once that something changed, and what comes within the same frame together when it is over: each time
 * all listeners in one go, so that React draws once. The store itself has every change at once.
 */
export function byFrame(subscribe: Subscribe): Subscribe {
  const listeners = new Set<Listener>()
  let leave: (() => void) | undefined
  let resting: ReturnType<typeof setTimeout> | undefined
  let hasNews = false
  const tell = () => {
    hasNews = false
    resting = setTimeout(() => {
      resting = undefined
      if (hasNews) tell()
    }, FRAME_MS)
    for (const listener of [...listeners]) listener()
  }
  const hear = () => {
    if (resting === undefined) tell()
    else hasNews = true
  }
  return (listener) => {
    listeners.add(listener)
    leave ??= subscribe(hear)
    return () => {
      listeners.delete(listener)
      if (listeners.size > 0) return
      leave?.()
      leave = undefined
      clearTimeout(resting)
      resting = undefined
    }
  }
}
