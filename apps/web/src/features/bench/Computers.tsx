import { useQuery } from "@tanstack/react-query"
import { Link, usePage } from "@veynode/navigation/react"
import { Spinner } from "@veynode/ui"
import type { CSSProperties, ReactNode } from "react"
import { srcOf } from "@veynode/protocol"

import { isPlaceHeld, type Place, placeKey, showsDesktop } from "../../data/nodes"
import { screenQuery } from "../../data/queries"
import { ComputerIcon, useComputerPaint } from "../../shell/ComputerIcon"
import { stateOf } from "../../shell/reach"
import { useScreenTab } from "./global-tabs"
import "./computers.css"

/**
 * Every computer with what its screen shows, side by side: on the page New of a wide screen, and in the list of a phone. Those that are away
 * come last, and `children` after them. `marked`: each name has the computer's icon before it.
 */
export function Computers({ places, marked, children }: { places: Place[]; marked?: boolean; children?: ReactNode }) {
  const isAway = (place: Place) => Number(!isPlaceHeld(place) && place.view.status !== "connecting")
  return (
    <ul data-slot="computers" aria-label="Computers">
      {places
        .toSorted((a, b) => isAway(a) - isAway(b))
        .map((place) => (
          <Computer key={placeKey(place)} place={place} marked={marked} />
        ))}
      {children}
    </ul>
  )
}

/** Its picture leads to its screen, a tab of Global. Without one, as of the computer the person sits at, its icon is there. */
function Computer({ place, marked }: { place: Place; marked: boolean | undefined }) {
  const tab = useScreenTab(place)
  const { data, isError } = useQuery(screenQuery(place, usePage().active))
  const { name, view } = place
  const online = isPlaceHeld(place)
  const coming = view.status === "connecting"
  const state = coming ? "Connecting" : stateOf(place)
  const picture = online && !isError ? data : undefined
  const paint = useComputerPaint(place)
  const screen = picture ? (
    <img src={srcOf(picture)} alt="" decoding="sync" draggable={false} />
  ) : (
    <ComputerIcon place={place} size={56} />
  )
  const tinted = picture ? undefined : { "data-tinted": "", style: { "--computer-tint": paint } as CSSProperties }
  return (
    <li data-slot="computer" data-away={online || coming ? undefined : ""}>
      {!online || !showsDesktop(place) || !tab ? (
        <div data-part="screen" {...tinted}>
          {screen}
        </div>
      ) : tab.href !== undefined ? (
        <Link to={tab.href} data-part="screen" aria-label={`Desktop of ${name}`} {...tinted}>
          {screen}
        </Link>
      ) : (
        <button
          type="button"
          data-part="screen"
          data-opening={tab.isOpening ? "" : undefined}
          aria-label={`Desktop of ${name}`}
          onClick={() => !tab.isOpening && tab.open()}
          {...tinted}
        >
          {screen}
          {tab.isOpening && <Spinner />}
        </button>
      )}
      <span data-part="name">
        {marked && <ComputerIcon place={place} size={18} />}
        <span>{name}</span>
      </span>
      {/* That all is well goes without saying. The line stays, so that nothing moves when it is not. */}
      <span data-part="status">{state === "Connected" ? "" : state}</span>
    </li>
  )
}
