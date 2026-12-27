import { TraceDescription } from "@veynode/ui"
import { createContext, useContext, useLayoutEffect, useState } from "react"

/** What is over sooner needs no number. */
const LONG = 5

const two = (n: number) => String(n).padStart(2, "0")

/** "12s", "1m 04s", "3h 20m". */
export const spent = (seconds: number) => {
  const minutes = Math.floor(seconds / 60)
  if (minutes >= 60) return `${Math.floor(minutes / 60)}h ${two(minutes % 60)}m`
  return minutes === 0 ? `${seconds}s` : `${minutes}m ${two(seconds % 60)}s`
}

/** Whether it can be seen what goes on: under another page nothing is counted. */
export const IsSeenContext = createContext(true)

/** How long it goes on already. Undefined for what does not. */
export function useSeconds(since: number): number
export function useSeconds(since: number | undefined): number | undefined
export function useSeconds(since: number | undefined): number | undefined {
  const [seconds, setSeconds] = useState(0)
  const isSeen = useContext(IsSeenContext)
  // Before the browser draws: once it is seen again it is right at once.
  useLayoutEffect(() => {
    if (since === undefined || !isSeen) return
    let timer: ReturnType<typeof setTimeout>
    const count = () => {
      const gone = Date.now() - since
      // The clock of its computer may be ahead.
      setSeconds(Math.max(0, Math.floor(gone / 1000)))
      timer = setTimeout(count, 1000 - (gone % 1000))
    }
    count()
    return () => clearTimeout(timer)
  }, [since, isSeen])
  return since === undefined ? undefined : seconds
}

/** How long something goes on already, once that is long. */
export function Elapsed({ since }: { since: number }) {
  const seconds = useSeconds(since)
  // Screen readers would hear another name of the line each second.
  return seconds < LONG ? null : <TraceDescription aria-hidden>{spent(seconds)}</TraceDescription>
}
