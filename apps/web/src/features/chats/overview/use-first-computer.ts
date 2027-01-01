import { useState } from "react"

import type { Place } from "../../../data/nodes"

/**
 * The way to the first computer stands where that will be (`FirstComputer`). `waits`: there is none yet, or its screen is
 * not here yet. `leaves`: that lights up.
 */
export type Adds = "waits" | "leaves" | undefined

export function useFirstComputer(places: Place[]) {
  const [adds, setAdds] = useState<Adds>()
  const hasNone = places.length === 0
  if (hasNone && adds !== "waits") setAdds("waits")
  return { place: places[0], adds: hasNone ? "waits" : adds, onChange: setAdds } as const
}

export type First = ReturnType<typeof useFirstComputer>
