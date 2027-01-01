import { useId, useMemo } from "react"

import { faceColor, type FaceLook, uniqueIds } from "./look"
import { type Mood, screenFace } from "./screen-face"

type How = { mood?: Mood; animated: boolean; peek?: boolean; lean?: boolean }

/** The SVG of a face, with ids that no other on the page has. */
export function useFace(
  { head, accessory, tone, seed }: FaceLook,
  { mood = "idle", animated, peek = false, lean = false }: How,
): string {
  const suffix = useId().replace(/[^\w-]/g, "")
  return useMemo(
    () => uniqueIds(screenFace({ head, accessory, color: faceColor(tone), mood, animated, peek, lean, seed }), suffix),
    [suffix, head, accessory, tone, seed, mood, animated, peek, lean],
  )
}
