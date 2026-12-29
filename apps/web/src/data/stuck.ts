import { useSyncExternalStore } from "react"

/**
 * The next one that hears nothing for as long as a call waits ends no sooner than this. It began when the gateway could
 * be reached already: what hangs since a network that was gone tells nothing.
 */
const NEXT_MS = 19_000
/** What was longer ago has nothing to do with it. */
const AGO_MS = 120_000

/** When the first of them ran out, while the gateway could be asked another way. */
let since: number | undefined
let isStuck = false
const listeners = new Set<() => void>()
let reload = () => {}

function become(stuck: boolean): void {
  if (stuck === isStuck) return
  isStuck = stuck
  for (const listener of listeners) listener()
}

/**
 * Whether the sockets of this page get nowhere. After a change of network an iPhone may keep those of a page that is
 * open from leaving it, for minutes, while another page connects at once.
 */
export const sockets = {
  /** One was answered, if only by a refusal, or nothing is known of them any more. */
  answered(): void {
    since = undefined
    become(false)
  },

  /** One heard nothing for as long as it was waited for. `reaches`: whether the gateway can be asked another way. */
  async ranOut(reaches: () => Promise<boolean>): Promise<void> {
    const now = Date.now()
    // Without a network a new page would get no further.
    if (!(await reaches())) return sockets.answered()
    if (since === undefined || now - since > AGO_MS) since = now
    if (now - since < NEXT_MS) return
    become(true)
    reload()
  },

  /** `act`: a new page would help. It may come again, and whoever hears it sees whether something would be lost. */
  onStuck(act: () => void): void {
    reload = act
  },
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const useIsStuck = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => isStuck,
    () => false,
  )
