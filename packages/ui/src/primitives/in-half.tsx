import * as React from "react"

import { halfAt, halves } from "../lib/fold"

/** Where the page was pressed last: what opens then, opens there. */
let pressed: { x: number; y: number } | undefined
if (typeof document !== "undefined")
  document.addEventListener("pointerdown", ({ clientX: x, clientY: y }) => void (pressed = { x, y }), {
    capture: true,
    passive: true,
  })

/**
 * The half of a folded screen that a menu has to stay in, chosen as it opens; undefined on a flat one. It goes inside of
 * the portal, which is mounted only then.
 */
export function InHalf({ children }: { children: (half: ReturnType<typeof halfAt>) => React.ReactNode }) {
  const [half] = React.useState(() => halfAt(pressed, halves()))
  return children(half)
}
