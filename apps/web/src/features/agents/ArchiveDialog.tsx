import type { OverlayComponent } from "@veynode/navigation/react"
import { Button, DialogAnswers, DialogDescription, DialogHeader, DialogTitle } from "@veynode/ui"

import { useOfNodes, usePlace } from "../../data/node"
import { Missing } from "../../shell/Missing"
import { useSessionOf } from "../../shell/use-session-of"
import { shellsBeside, useArchiveNow } from "./use-archive"

/** Asks before a chat is archived that has terminals beside it: they end, and do not come back with it. */
export const ArchiveDialog: OverlayComponent = ({ overlay, close }) => {
  const { session, missing } = useSessionOf(overlay)
  const place = usePlace(session?.id ?? "")
  const archive = useArchiveNow()
  const count = useOfNodes(() => (session ? shellsBeside(place, session).length : 0))
  if (!session) return <Missing>{missing}</Missing>
  return (
    <>
      <DialogHeader>
        <DialogTitle className="line-clamp-2 wrap-anywhere">Archive “{session.title}”?</DialogTitle>
        <DialogDescription>
          {count > 1 ? `The ${count} terminals beside it close` : "The terminal beside it closes"}, and what runs there
          stops.
        </DialogDescription>
      </DialogHeader>
      <DialogAnswers>
        <Button
          size="lg"
          onClick={() => {
            close()
            void archive(session)
          }}
        >
          Archive
        </Button>
      </DialogAnswers>
    </>
  )
}
