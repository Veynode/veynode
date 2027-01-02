import { Spinner } from "@veynode/ui"
import { ArrowUpCircleIcon, CircleAlertIcon } from "lucide-react"
import type { PointerEvent } from "react"

import { type Place, placeKey } from "../data/nodes"
import { useAppNavigator } from "../navigation"
import { badgeLabelOf, type Step, updateStateOf, wordsOf } from "./update-state"
import "./update-pill.css"

type UpdatePillProps = {
  place: Place
  step: Step
  size?: "sm" | "xs"
  className?: string | undefined
  onPointerDown?: ((event: PointerEvent<HTMLButtonElement>) => void) | undefined
}

/** Clickable status pill marking an outdated (or updating) computer and opening its upgrade dialog. */
export function UpdatePill({ place, step, size = "sm", className, onPointerDown }: UpdatePillProps) {
  const navigator = useAppNavigator()
  const state = updateStateOf(step)
  const label = badgeLabelOf(step)
  const detail = wordsOf(place, step)
  const title = state === "busy" ? `${place.name} · ${detail}` : `${place.name} · ${detail} · Click to update`
  return (
    <button
      type="button"
      data-slot="update-pill"
      data-state={state}
      data-size={size}
      title={title}
      aria-label={`Update ${place.name}: ${detail}`}
      className={className}
      onPointerDown={onPointerDown}
      onClick={() => navigator.openOverlay("update-computer", { param: placeKey(place) })}
    >
      {state === "busy" ? (
        <Spinner className="size-3 flex-none" />
      ) : state === "failed" ? (
        <CircleAlertIcon aria-hidden="true" />
      ) : (
        <ArrowUpCircleIcon aria-hidden="true" />
      )}
      <span>{label}</span>
    </button>
  )
}
