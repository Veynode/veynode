import { useQuery } from "@tanstack/react-query"
import { Link, usePage } from "@veynode/navigation/react"
import { Spinner } from "@veynode/ui"
import { ArrowUpCircleIcon, CircleAlertIcon } from "lucide-react"
import type { CSSProperties, ReactNode } from "react"
import { srcOf } from "@veynode/protocol"

import { isPlaceHeld, type Place, placeKey, showsDesktop } from "../../data/nodes"
import { screenQuery } from "../../data/queries"
import { useAppNavigator } from "../../navigation"
import { ComputerIcon, useComputerPaint } from "../../shell/ComputerIcon"
import { stateOf } from "../../shell/reach"
import { badgeLabelOf, updateStateOf, useUpdateStep, useUpdateSteps, wordsOf } from "../../shell/update-state"
import { useScreenTab } from "./global-tabs"
import "./computers.css"

/**
 * Every computer with what its screen shows, side by side: on the page New of a wide screen, and in the list of a phone. Those that are away
 * come last, and `children` after them. `marked`: each name has the computer's icon before it.
 */
export function Computers({ places, marked, children }: { places: Place[]; marked?: boolean; children?: ReactNode }) {
  const step = useUpdateSteps()
  const isAway = (place: Place) =>
    Number(!isPlaceHeld(place) && place.view.status !== "connecting" && step(place) === undefined)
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
  const navigator = useAppNavigator()
  const tab = useScreenTab(place)
  const { data, isError } = useQuery(screenQuery(place, usePage().active))
  const step = useUpdateStep(place)
  const { name, view } = place
  const online = isPlaceHeld(place)
  const coming = view.status === "connecting"
  const state = coming ? "Connecting" : stateOf(place)
  const picture = online && !isError ? data : undefined
  const paint = useComputerPaint(place)
  const updateState = step ? updateStateOf(step) : undefined
  const updateWords = step ? wordsOf(place, step) : undefined
  const openUpdate = () => navigator.openOverlay("update-computer", { param: placeKey(place) })
  const screen = picture ? (
    <img src={srcOf(picture)} alt="" decoding="sync" draggable={false} />
  ) : (
    <ComputerIcon place={place} size={56} />
  )
  const tinted = picture ? undefined : { "data-tinted": "", style: { "--computer-tint": paint } as CSSProperties }
  const canOpenDesktop = online && showsDesktop(place) && tab !== undefined
  return (
    <li data-slot="computer" data-away={online || coming || step ? undefined : ""} data-outdated={updateState}>
      <div data-part="preview">
        {canOpenDesktop ? (
          tab.href !== undefined ? (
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
          )
        ) : step ? (
          <button
            type="button"
            data-part="screen"
            aria-label={`Update ${name}: ${updateWords}`}
            title={`${name} · ${updateWords} · Click to update`}
            onClick={openUpdate}
            {...tinted}
          >
            {screen}
          </button>
        ) : (
          <div data-part="screen" {...tinted}>
            {screen}
          </div>
        )}
        {step && updateState && (
          <button
            type="button"
            data-part="update-badge"
            data-state={updateState}
            title={updateState === "busy" ? `${name} · ${updateWords}` : `${name} · ${updateWords} · Click to update`}
            aria-label={`Update ${name}: ${updateWords}`}
            onClick={openUpdate}
          >
            {updateState === "busy" ? (
              <Spinner className="size-3 flex-none" />
            ) : updateState === "failed" ? (
              <CircleAlertIcon aria-hidden="true" />
            ) : (
              <ArrowUpCircleIcon aria-hidden="true" />
            )}
            <span>{badgeLabelOf(step)}</span>
          </button>
        )}
      </div>
      <span data-part="name">
        {marked && <ComputerIcon place={place} size={18} />}
        <span>{name}</span>
      </span>
      {step && updateState ? (
        <button
          type="button"
          data-part="status"
          data-state={updateState}
          title={`${name} · ${updateWords} · Click to update`}
          onClick={openUpdate}
        >
          {updateWords}
        </button>
      ) : (
        /* That all is well goes without saying. The line stays, so that nothing moves when it is not. */
        <span data-part="status">{state === "Connected" ? "" : state}</span>
      )}
    </li>
  )
}
