import { bytesInWords } from "@veynode/chat"
import { Button, Dialog, DialogContent, Notice, Spinner } from "@veynode/ui"
import { ChevronDownIcon } from "lucide-react"
import { useState } from "react"

import type { Place } from "../../data/nodes"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { tell } from "../../shell/tell"
import { computerInWords, computerName } from "../agents/folder-name"
import { SetUpChoices } from "../agents/SetUpChoices"
import { envInWords, type SetsUpThere } from "../agents/use-set-up"

type OutdatedNoticeProps = { place: Place; name: string; old: Place }

/** In its place when a Veynode is too old for that: the page has gone to another folder, and that is not to go unseen. */
export function OutdatedNotice({ place, name, old }: OutdatedNoticeProps) {
  return (
    <div data-slot="newer-work">
      <Notice>
        <ComputerIcon place={place} size={32} />
        <div data-part="words">
          <b>
            {name} is not on {computerInWords(place)}
          </b>
          <small>Update Veynode on {computerInWords(old)} to set it up from here</small>
        </div>
      </Notice>
    </div>
  )
}

type SetUpNoticeProps = {
  /** The computer that is chosen on the page. */
  place: Place
  setUp: SetsUpThere
  /** Gets it there without a message. */
  onSetUp: () => Promise<void>
}

/** Over the composer of a new chat, when the computer that is chosen does not have the project of the page yet. */
export function SetUpNotice({ place, setUp, onSetUp }: SetUpNoticeProps) {
  const [isStarting, setStarting] = useState(false)
  const [chooses, setChooses] = useState(false)
  const { name, from, about, isAway, error, choices } = setUp
  const env = about?.env ?? []
  const comes = [
    `Comes from ${computerInWords(from.place)}`,
    env.length > 0 && `${choices.bringsEnv ? "with" : "without"} ${envInWords(env)}`,
  ]
  const says = error
    ? error.message
    : isAway
      ? [
          `${computerName(from.place)} has it, but is offline`,
          env.length > 0 && choices.bringsEnv && `with ${envInWords(env)}`,
        ]
          .filter(Boolean)
          .join(" · ")
      : [comes.filter(Boolean).join(", "), about && bytesInWords(about.bytes)].filter(Boolean).join(" · ")
  const start = () => {
    setChooses(false)
    setStarting(true)
    void onSetUp()
      .catch((error: unknown) => tell(error as Error))
      .finally(() => setStarting(false))
  }
  const press = (
    <Button disabled={isStarting} onClick={start}>
      {isStarting && <Spinner />}
      {isAway ? "Set up later" : "Set up"}
    </Button>
  )
  return (
    <div data-slot="newer-work">
      <Notice>
        <ComputerIcon place={place} size={32} />
        <div data-part="words">
          <b>
            {name} is not on {computerInWords(place)} yet
          </b>
          <small>{says}</small>
        </div>
        {isAway ? (
          press
        ) : (
          <span data-part="split">
            {press}
            <Button aria-label="Choose what comes along" disabled={isStarting} onClick={() => setChooses(true)}>
              <ChevronDownIcon />
            </Button>
          </span>
        )}
      </Notice>
      <Dialog open={chooses} onOpenChange={setChooses}>
        <DialogContent>
          <SetUpChoices to={place} setUp={setUp} onStart={start} />
        </DialogContent>
      </Dialog>
    </div>
  )
}
