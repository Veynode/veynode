import { usePage } from "@veynode/navigation/react"
import { useEffect, useState } from "react"

import type { Place } from "../../../data/nodes"

/** A computer that has not answered by then may never do. */
const ANSWER_MS = 1500

/** The page is seen, and the computers have answered. From then on, until it is left, nothing on it moves. */
export function useSettled(places: Place[]): boolean {
  const isConnecting = places.some(({ view }) => view.status === "connecting")
  const { active } = usePage()
  const [isLate, setLate] = useState(false)
  useEffect(() => {
    if (!active) return
    const timer = setTimeout(() => setLate(true), ANSWER_MS)
    return () => {
      clearTimeout(timer)
      setLate(false)
    }
  }, [active])
  return active && (isLate || !isConnecting)
}
