import type { OverlayComponent } from "@veynode/navigation/react"
import { Button, DialogDescription, DialogHeader, DialogTitle } from "@veynode/ui"
import { CheckIcon, PanelsTopLeftIcon } from "lucide-react"
import { useState } from "react"

import { loadAnew, usePageIsOld } from "../../data/new-page"
import { usePlaces } from "../../data/node"
import { type Place, placeKey, tooOld } from "../../data/nodes"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { stateOf } from "../../shell/reach"
import { UpdateMark } from "../../shell/UpdateMark"
import { canStart, isUnderWay, type Step, upToDate, useUpdating, wordsOf } from "../../shell/updating"
import { Row, Rows } from "./Rows"

/** The computers with a newer version, and what each says of it. */
export const UpdateDialog: OverlayComponent = () => {
  const places = usePlaces()
  const { step, start, show } = useUpdating()
  const hasNewPage = usePageIsOld()
  const pageIsOld = hasNewPage || places.some(({ view }) => tooOld(view) === "page")
  // One that was updated here stays, and says so.
  const [seen, setSeen] = useState<string[]>([])
  const more = places.filter((place) => step(place) && !seen.includes(placeKey(place)))
  if (more.length > 0) setSeen([...seen, ...more.map(placeKey)])
  const shown = places.filter((place) => seen.includes(placeKey(place)))
  const found = shown.filter((place) => canStart(step(place)))
  const isOnly = shown.length === 1
  // One that is too old does not say how it is set.
  const waits = found.some(({ view: { status, config } }) => status === "online" && config.autoUpdate)
  return (
    <>
      <DialogHeader>
        <DialogTitle>{shown.length > 0 || pageIsOld ? "Update Veynode" : "Veynode is up to date"}</DialogTitle>
        {waits && (
          <DialogDescription>
            Without this, a computer updates by itself once nobody and no agent has used it for ten minutes.
          </DialogDescription>
        )}
      </DialogHeader>
      {(shown.length > 0 || pageIsOld) && (
        <Rows>
          {shown.map((place) => (
            <ComputerUpdate
              key={placeKey(place)}
              place={place}
              step={step(place)}
              hasButton={!isOnly}
              onStart={() => void start([place], { isListed: true })}
              onShow={() => show([place])}
            />
          ))}
          {pageIsOld && (
            <Row icon={<PanelsTopLeftIcon />} name="This page">
              <Button size="sm" variant="outline" onClick={loadAnew}>
                Reload
              </Button>
            </Row>
          )}
        </Rows>
      )}
      {(found.length > 1 || (isOnly && found.length === 1)) && (
        <Button size="lg" onClick={() => void start(found, { isListed: true })}>
          {isOnly ? "Update now" : "Update all"}
        </Button>
      )}
    </>
  )
}

type ComputerUpdateProps = {
  place: Place
  step: Step | undefined
  /** A single one has it at the foot of the dialog. */
  hasButton: boolean
  onStart: () => void
  onShow: () => void
}

function ComputerUpdate({ place, step, hasButton, onStart, onShow }: ComputerUpdateProps) {
  const { name, view } = place
  const isDone = !step && view.status === "online"
  return (
    <Row
      icon={<ComputerIcon place={place} size="row" />}
      name={name}
      detail={step ? wordsOf(place, step) : isDone && view.update ? upToDate(view.update) : stateOf(place)}
    >
      <UpdateMark step={step} />
      {isDone && <CheckIcon aria-hidden className="size-5 text-muted-foreground" />}
      {canStart(step)
        ? hasButton && (
            <Button size="sm" variant="outline" aria-label={`Update ${name}`} onClick={onStart}>
              Update
            </Button>
          )
        : step &&
          !isUnderWay(step) && (
            <Button size="sm" variant="outline" aria-label={`Show what is wrong on ${name}`} onClick={onShow}>
              Show
            </Button>
          )}
    </Row>
  )
}
