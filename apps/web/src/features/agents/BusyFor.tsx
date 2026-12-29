import { usePageShown } from "@veynode/navigation/react"
import { useLayoutEffect, useState } from "react"

import { busyFor } from "./busy-for"

const MINUTE = 60_000

/** How long a chat works already, by the minute: a list that counts seconds is never at rest. */
export function BusyFor({ since }: { since: number }) {
  const [gone, setGone] = useState(0)
  const isSeen = usePageShown()
  useLayoutEffect(() => {
    if (!isSeen) return
    let timer: ReturnType<typeof setTimeout>
    const count = () => {
      // The clock of its computer may be ahead.
      const now = Math.max(0, Date.now() - since)
      setGone(now)
      timer = setTimeout(count, MINUTE - (now % MINUTE))
    }
    count()
    return () => clearTimeout(timer)
  }, [since, isSeen])
  const text = busyFor(gone)
  return text && <span>{text}</span>
}
