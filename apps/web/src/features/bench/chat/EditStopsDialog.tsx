import type { OverlayComponent } from "@veynode/navigation/react"
import { Button, DialogAnswers, DialogDescription, DialogHeader, DialogTitle } from "@veynode/ui"
import { useAtomValue } from "jotai"

import { usePlace } from "../../../data/node"
import { Missing } from "../../../shell/Missing"
import { tell } from "../../../shell/tell"
import { endEditing, stoppingAtom } from "./use-editing"

/** Asks before a changed message is sent that stops what runs in the background. */
export const EditStopsDialog: OverlayComponent = ({ overlay, close }) => {
  const asked = useAtomValue(stoppingAtom)
  const { node: there } = usePlace(overlay.param ?? "")
  if (!asked || asked.sessionId !== overlay.param) return <Missing>This message is not waiting any more.</Missing>
  const { sessionId, seq, prompt, titles } = asked
  return (
    <>
      <DialogHeader>
        <DialogTitle>Stop what runs in the background?</DialogTitle>
        <DialogDescription className="line-clamp-4 wrap-anywhere">
          Sending the changed message stops {titles.map((title) => `“${title}”`).join(", ")}.
        </DialogDescription>
      </DialogHeader>
      <DialogAnswers>
        <Button
          size="lg"
          onClick={() => {
            close()
            void there.edit(sessionId, seq, prompt, true).then(() => endEditing(sessionId), tell)
          }}
        >
          Stop and send
        </Button>
      </DialogAnswers>
    </>
  )
}
