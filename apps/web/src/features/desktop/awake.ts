import { useEffect } from "react"

/** After so long in which the person does nothing, the screen may go dark as it would. */
export const IDLE_MS = 5 * 60_000
const ACTS = ["pointerdown", "pointermove", "keydown", "wheel"]

type Lock = { released: boolean; release: () => Promise<void> }

/**
 * Holds a lock that keeps the screen on, from now until the person has done nothing for `IDLE_MS`, and again once they
 * do (`acted`). `request` may refuse, as with little battery: it is asked anew with what they do next.
 */
export function keepAwake(request: () => Promise<Lock>): { acted: () => void; end: () => void } {
  let lock: Lock | undefined
  let idle: ReturnType<typeof setTimeout> | undefined
  let isAsking = false
  /** Not ended, and not idle. */
  let isWanted = false
  const release = () => {
    isWanted = false
    clearTimeout(idle)
    void lock?.release().catch(() => {})
    lock = undefined
  }
  const acted = () => {
    isWanted = true
    clearTimeout(idle)
    idle = setTimeout(release, IDLE_MS)
    // The browser may have let go of it by itself.
    if (isAsking || (lock && !lock.released)) return
    isAsking = true
    request().then(
      (got) => {
        isAsking = false
        if (isWanted) lock = got
        else void got.release().catch(() => {})
      },
      () => {
        isAsking = false
      },
    )
  }
  acted()
  return { acted, end: release }
}

/** The screen of this device stays on while `on`, and the person has done something of late. */
export function useAwake(on: boolean): void {
  useEffect(() => {
    // Not every browser can, and none on a page without TLS.
    if (!on || !("wakeLock" in navigator)) return
    const awake = keepAwake(() => navigator.wakeLock.request("screen"))
    for (const name of ACTS) addEventListener(name, awake.acted, { capture: true, passive: true })
    return () => {
      for (const name of ACTS) removeEventListener(name, awake.acted, true)
      awake.end()
    }
  }, [on])
}
