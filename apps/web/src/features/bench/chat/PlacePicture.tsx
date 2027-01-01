import { useQuery } from "@tanstack/react-query"
import { usePageShown } from "@veynode/navigation/react"
import type { BenchTab } from "@veynode/protocol"
import { GlobeIcon } from "lucide-react"
import { type ReactNode, useEffect, useState } from "react"

import { isPlaceHeld, type Place } from "../../../data/nodes"
import { screenQuery } from "../../../data/queries"
import { ComputerIcon } from "../../../shell/ComputerIcon"
import { useIsVisible } from "../../../shell/use-visible"
import { LivePicture } from "./LivePicture"
import { canWatch } from "./watched"

/** A page that has shown nothing for so long will not: it is looked at no more until the person comes back. */
const WAIT_MS = 15_000
/** The first picture may be of a page that has drawn nothing yet: those right after it are still shown. */
const SETTLES_MS = 1_500

/** The person may also come back from another app, such as the one they have just confirmed a sign-in in. */
function useIsLookedAt(): boolean {
  const isShown = usePageShown()
  return useIsVisible() && isShown
}

/** In the room of the picture, so that the card stays as high. `why`: it will not come. */
const None = ({ icon, why }: { icon: ReactNode; why?: string | undefined }) => (
  <span data-part="none">
    {icon}
    {why}
  </span>
)

/** What the screen of a computer shows, now and then, or why that is not seen. It is asked for here, and kept nowhere. */
export function ScreenPicture({ place }: { place: Place }) {
  // Who comes back has just done something there: what was seen before says nothing.
  const { data, error } = useQuery({ ...screenQuery(place, useIsLookedAt()), staleTime: 0 })
  const isHeld = isPlaceHeld(place)
  if (data && !error && isHeld)
    return <img src={`data:${data.mimeType};base64,${data.data}`} alt="" decoding="async" draggable={false} />
  return <None icon={<ComputerIcon place={place} size={56} />} why={isHeld ? error?.message : "Not connected"} />
}

/** One picture of the page in a tab, and another each time the person comes back to the chat. */
export function PagePicture({ sessionId, tab, place }: { sessionId: string; tab: BenchTab | undefined; place: Place }) {
  const isShown = useIsLookedAt()
  const isHeld = isPlaceHeld(place)
  const [came, setCame] = useState<"first" | "drawn" | "late">()
  // Not while it is only tried again: that would count as waiting, and what was seen before is old by then.
  const isLooking = isShown && place.view.status === "online"
  if (!isLooking && came) setCame(undefined)
  const isLive = isLooking && (!came || came === "first")
  const hasFirst = came === "first"
  useEffect(() => {
    if (!isLive) return
    const timer = setTimeout(() => setCame(hasFirst ? "drawn" : "late"), hasFirst ? SETTLES_MS : WAIT_MS)
    return () => clearTimeout(timer)
  }, [isLive, hasFirst])
  const globe = <GlobeIcon size={40} className="opacity-50" />
  if (!tab) return <None icon={globe} why="This page was closed" />
  if (!isHeld) return <None icon={globe} why="Not connected" />
  if (came === "late" || !canWatch(tab, place.view.protocol)) return <None icon={globe} why="No picture of this page" />
  return (
    <LivePicture
      sessionId={sessionId}
      tab={tab}
      place={place}
      isLive={isLive}
      onPicture={() => setCame((now) => now ?? "first")}
    />
  )
}
