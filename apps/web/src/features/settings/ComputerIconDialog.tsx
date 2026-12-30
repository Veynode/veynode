import { useMutation } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import { DialogSubject, type StickerKind } from "@veynode/ui"

import type { Place } from "../../data/nodes"
import { nodeMutation } from "../../data/queries"
import { ComputerIcon, usualComputer, useUsualComputerColor } from "../../shell/ComputerIcon"
import { COMPUTER_VARIANTS, COMPUTERS, IconChoice } from "../../shell/IconChoice"
import { Missing } from "../../shell/Missing"
import { usePlaceOf } from "../../shell/use-place-of"

/** A computer's icon, to choose. The computer keeps it itself, so it is the same on every device. */
export const ComputerIconDialog: OverlayComponent = ({ overlay }) => {
  const { place, missing } = usePlaceOf(overlay.param)
  if (!place) return <Missing>{missing}</Missing>
  return (
    <>
      <DialogSubject icon={<ComputerIcon place={place} size={32} />} name={place.name} />
      <Choice place={place} />
    </>
  )
}

/** Apple models (folded under the Apple tile) and those with the mark of its system come first. */
function kindsOf({ view }: Place): Partial<Record<StickerKind, string>> {
  const system = view.system ?? "any"
  return {
    apple: "Mac",
    [`laptop-${system}`]: "Laptop with a mark",
    [`desktop-${system}`]: "Desktop with a mark",
    [`mini-${system}`]: "Mini computer with a mark",
    [`server-${system}`]: "Server with a mark",
    [`cloud-${system}`]: "Cloud with a mark",
    ...COMPUTERS,
  }
}

function Choice({ place }: { place: Place }) {
  const set = useMutation(nodeMutation("config/set", place.node))
  // The new one comes back from the node, to every page.
  return (
    <IconChoice
      icon={place.view.config.icon}
      kinds={kindsOf(place)}
      variants={COMPUTER_VARIANTS}
      usual={usualComputer(place)}
      usualColor={useUsualComputerColor(place)}
      independent
      onChoose={(icon) => set.mutate({ icon })}
    />
  )
}
