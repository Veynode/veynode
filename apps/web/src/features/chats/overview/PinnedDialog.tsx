import type { OverlayComponent } from "@veynode/navigation/react"
import { Action, Actions, DialogSubject } from "@veynode/ui"
import { PinOffIcon } from "lucide-react"

import { usePlaces } from "../../../data/node"
import { Missing } from "../../../shell/Missing"
import { CardIcon } from "./CardIcon"
import { usePinned } from "./use-cards"

/** What can be done with an App or a tool that is pinned, for a phone. The overlay is about its key. */
export const PinnedDialog: OverlayComponent = ({ overlay, close }) => {
  const places = usePlaces()
  const { now, pin } = usePinned(places, undefined)
  const card = now.find(({ key }) => key === overlay.param)
  if (!card || card.kind === "chat") {
    // Only the computer itself knows what is pinned of it.
    const isAway = places.some(({ view }) => view.status !== "online")
    return <Missing>{isAway ? "Its computer is not connected" : "Not pinned any more"}</Missing>
  }
  const { title, place } = card
  return (
    <>
      <DialogSubject icon={<CardIcon card={card} size={32} />} name={title} place={place.name} />
      <Actions>
        <Action
          icon={<PinOffIcon />}
          name="Unpin"
          onClick={() => {
            close()
            pin(card, false)
          }}
        />
      </Actions>
    </>
  )
}
