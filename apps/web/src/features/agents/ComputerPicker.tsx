import { SettingButton } from "@veynode/chat"
import { Picker, useIsMobile } from "@veynode/ui"
import { ChevronDownIcon } from "lucide-react"

import type { Place } from "../../data/nodes"
import { rowsOf } from "../../data/row-of"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { Thing, THING } from "../../shell/Thing"
import { computerName } from "./folder-name"
import { doingOf } from "./folders"
import { isArchived } from "./use-archive"

type ComputerPickerProps = {
  places: Place[]
  value: Place
  /** Undefined: the one this page comes from. */
  onChange: (id: string | undefined) => void
  /** As a `Thing`; `lands`: one that was chosen just now. */
  large?: boolean | "lands"
}

const HERE = "here"

const isAway = ({ view }: Place) => view.status !== "online"
const labelOf = (place: Place) => (isAway(place) ? `${computerName(place)} (not connected)` : computerName(place))

/** How busy it is, to choose by. Nothing where no chat works or waits, and nobody knows it of one that is away. */
function atWork(place: Place): string | undefined {
  if (isAway(place)) return undefined
  // A chat with several in it counts once, as its row in the list does.
  const all = rowsOf(place.view)
    .filter((session) => !isArchived(session))
    .map(doingOf)
  const working = all.filter((status) => status === "running").length
  const waiting = all.filter((status) => status === "waiting").length
  const words = [working && `${working} working`, waiting && `${waiting} waiting`].filter(Boolean)
  return words.join(", ") || undefined
}

/** The computer a new chat works on. One that is not connected is there to see, not to choose. */
export function ComputerPicker({ places, value, onChange, large = false }: ComputerPickerProps) {
  const phone = useIsMobile()
  return (
    <Picker
      title="Work on"
      button={<SettingButton className="gap-1.5" aria-label={`Computer: ${labelOf(value)}`} />}
      choices={places.map((place) => ({
        id: place.id ?? HERE,
        name: labelOf(place),
        icon: <ComputerIcon place={place} size={phone ? "row" : 20} />,
        end: atWork(place),
        disabled: isAway(place),
      }))}
      value={value.id ?? HERE}
      onChoose={(id) => onChange(id === HERE ? undefined : id)}
      align="start"
      className="w-72"
    >
      {large ? (
        <Thing id={value.id ?? HERE} name={computerName(value)} lands={large === "lands"}>
          <ComputerIcon place={value} size={THING} />
        </Thing>
      ) : (
        <>
          <ComputerIcon place={value} size={20} />
          <span className="truncate">{computerName(value)}</span>
          <ChevronDownIcon />
        </>
      )}
    </Picker>
  )
}
