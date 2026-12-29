import { useAtom } from "jotai"
import { type ReactNode, type Ref, useLayoutEffect, useRef } from "react"

import { type Carried, carriedAtom, setGhost } from "./carry"
import { TabIcon, titleOf } from "./look"
import { paramOf } from "./tab-menu"

export const LOOKS = {
  room: "rounded-lg bg-primary/10 ring-1 ring-primary/30 ring-inset",
  /** The person has to see what is under the pointer. */
  screen: "rounded-lg ring-2 ring-primary ring-inset",
  row: "rounded-md bg-primary/10 ring-1 ring-primary/50 ring-inset",
}
/** So long it takes to its place once it is let go. */
const LAND_MS = 160

/** The strip of a chat calls a tab by its id, and that of Global by its key. */
const tabsNamed = (...names: string[]) => names.map((name) => `[data-tab="${CSS.escape(name)}"]`).join(", ")

/** The tab that is dragged through the window, and what becomes of it there. There is one for the whole app. */
export function CarriedTab() {
  const [carried, setCarried] = useAtom(carriedAtom)
  return carried && <Layer {...carried} onLanded={() => setCarried(undefined)} />
}

/** Over everything while something is held, or an App would take the pointer. */
export const HeldLayer = ({
  ref,
  isLanding = false,
  children,
}: {
  ref?: Ref<HTMLDivElement>
  isLanding?: boolean | undefined
  children: ReactNode
}) => (
  <div
    ref={ref}
    className={`fixed inset-0 z-(--layer-carried) cursor-grabbing overflow-clip ${isLanding ? "pointer-events-none" : ""}`}
  >
    {children}
  </div>
)

function Layer({ held: { sessionId, tab }, drop, isLanding, onLanded }: Carried & { onLanded: () => void }) {
  const ghost = useRef<HTMLDivElement>(null)
  // It may be a DOMRect, whose sides are not its own fields.
  const { left, top, width = 0, height = 0 } = drop?.box ?? {}
  /** It hangs under the row that takes it, or nobody could read which that is. */
  const isLow = drop?.look === "row" && !isLanding
  useLayoutEffect(() => {
    if (!isLanding) return
    // A row of the list takes it in: its place among the tabs there is not to be seen.
    const isGone = drop.look === "row"
    const place = isGone ? undefined : document.querySelector(tabsNamed(tab.id, paramOf(sessionId, tab.id)))
    const box = isGone ? drop.box : place?.getBoundingClientRect()
    if (!box || matchMedia("(prefers-reduced-motion: reduce)").matches) return onLanded()
    const how = { duration: LAND_MS, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }
    const there = `translate(${box.left}px, ${box.top + box.height / 2}px) translate(0, -50%)`
    const flight = ghost.current!.animate(
      isGone ? { transform: `${there} scale(0.8)`, opacity: 0 } : { transform: there },
      // It stays there until it is taken away.
      { ...how, fill: "forwards" },
    )
    // It is there once.
    const hidden = place?.animate({ opacity: [0, 0] }, how)
    flight.onfinish = onLanded
    return () => {
      flight.cancel()
      hidden?.cancel()
    }
    // It sets off once.
  }, [isLanding])
  return (
    <HeldLayer isLanding={isLanding}>
      {drop && !isLanding && <div className={`absolute ${LOOKS[drop.look]}`} style={{ left, top, width, height }} />}
      <div
        ref={(element) => {
          ghost.current = element
          setGhost(element)
        }}
        data-slot="tab"
        className={`absolute left-0 flex origin-left items-center gap-1.5 bg-popover pr-3 pl-2 text-sm whitespace-nowrap shadow-lg transition-[top] duration-(--dur-tint) ease-(--ease-out) motion-reduce:transition-none ${isLow ? "top-8" : "top-0"} ${drop ? "" : "opacity-60"}`}
      >
        <TabIcon sessionId={sessionId} tab={tab} size={20} />
        {titleOf(sessionId, tab)}
      </div>
    </HeldLayer>
  )
}
