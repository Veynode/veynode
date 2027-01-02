import { Button, Spinner } from "@veynode/ui"
import { PlusIcon, UnplugIcon } from "lucide-react"
import type { ReactNode } from "react"

import { usePlaces } from "../../data/node"
import { isPlaceHeld, type Place, placeKey } from "../../data/nodes"
import { useAppNavigator } from "../../navigation"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { newsOf } from "../../shell/reach"
import { UpdateMark } from "../../shell/UpdateMark"
import { UpdatePill } from "../../shell/UpdatePill"
import { canStart, isUnderWay, useUpdateStep, useUpdateSteps, wordsOf } from "../../shell/update-state"
import { Row, Rows, Section } from "./Rows"
import { otherVersion } from "./updates"

type PerComputerProps = {
  /** What one of them has. It is connected. */
  children: (place: Place) => ReactNode
  /** One button beside its name. */
  action?: (place: Place) => ReactNode
}

/** What each computer has, under its name. Where there is only one, the page's title says enough. */
export function PerComputer({ children, action }: PerComputerProps) {
  const places = usePlaces()
  const step = useUpdateSteps()
  const [first, ...others] = places
  if (first && others.length === 0) return <Has place={first}>{children}</Has>
  return (
    <div className="flex flex-col gap-5">
      {places.map((place) => {
        const { isHere, name, view } = place
        const updateStep = step(place)
        return (
          <Section
            key={placeKey(place)}
            icon={<ComputerIcon place={place} size={20} />}
            name={name}
            note={updateStep ? <UpdatePill place={place} step={updateStep} size="xs" /> : isHere && "This computer"}
            action={isPlaceHeld(place) && action && <div inert={view.status !== "online"}>{action(place)}</div>}
          >
            <Has place={place}>{children}</Has>
          </Section>
        )
      })}
    </div>
  )
}

/** While the connection is tried again, what was there stays as it is, only out of reach. */
function Has({ place, children }: { place: Place; children: PerComputerProps["children"] }) {
  if (!isPlaceHeld(place)) return <Away place={place} />
  const isAway = place.reach === "reconnecting"
  return (
    <div className="relative">
      <div inert={isAway && place.view.status !== "online"} className={isAway ? "opacity-50" : undefined}>
        {children(place)}
      </div>
      {isAway && (
        <p
          role="status"
          className="absolute inset-0 m-auto flex size-fit items-center gap-1.5 rounded-full bg-black/65 px-3 py-1 text-xs text-white"
        >
          <Spinner /> {newsOf(place, true)}
        </p>
      )}
    </div>
  )
}

/** As its `action`: adds one of the person's own there. */
export function AddTo({ place, overlay, label }: { place: Place; overlay: "add-agent" | "server"; label: string }) {
  const navigator = useAppNavigator()
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      onClick={() => navigator.openOverlay(overlay, { param: placeKey(place) })}
    >
      <PlusIcon />
    </Button>
  )
}

function Away({ place }: { place: Place }) {
  const { view, reach } = place
  const step = useUpdateStep(place)
  const navigator = useAppNavigator()
  return (
    <Rows>
      {view.status === "connecting" || reach === "lapse" || reach === "reconnecting" ? (
        <Row icon={<Spinner />} name={view.status === "connecting" ? "Connecting" : "Reconnecting"} />
      ) : step ? (
        <Row icon={<UnplugIcon />} name="Not connected" detail={wordsOf(place, step)}>
          <UpdateMark step={step} />
          {!isUnderWay(step) && (
            <Button
              size="sm"
              variant={canStart(step) ? "default" : "outline"}
              onClick={() => navigator.openOverlay("update-computer", { param: placeKey(place) })}
            >
              {canStart(step) ? "Update" : "Show"}
            </Button>
          )}
        </Row>
      ) : (
        <Row icon={<UnplugIcon />} name="Not connected" {...otherVersion(place)} />
      )}
    </Rows>
  )
}
