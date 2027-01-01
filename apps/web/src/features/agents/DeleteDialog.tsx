import type { OverlayComponent } from "@veynode/navigation/react"
import { Button, DialogAnswers, DialogDescription, DialogHeader, DialogTitle } from "@veynode/ui"

import { nodes, useOfNodes } from "../../data/node"
import { connected } from "../../shell/connected"
import { Missing } from "../../shell/Missing"
import { takeAway } from "../../shell/take-away"
import { useSessionOf } from "../../shell/use-session-of"
import { useLeaveSession } from "./session-link"

/** Asks before a session is deleted. */
export const DeleteDialog: OverlayComponent = ({ overlay, close }) => {
  const leave = useLeaveSession()
  const { session, missing } = useSessionOf(overlay)
  const others = useOfNodes(() => {
    if (!session) return 0
    const { sides } = nodes.of(session.id).node.view()
    return sides.filter(({ full, parentSessionId }) => full && parentSessionId === session.id).length
  })
  if (!session) return <Missing>{missing}</Missing>
  const { id, title, agent } = session
  const remove = () => {
    const { node: there } = nodes.of(id)
    if (!connected(there)) return
    close()
    leave(id)
    takeAway("session", id, title, there)
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle className="line-clamp-2 wrap-anywhere">Delete “{title}”?</DialogTitle>
        <DialogDescription>
          {others > 0 && `${others === 1 ? "Its other chat goes" : `Its ${others} other chats go`} with it. `}
          Anything running in it stops.{agent !== undefined && " The agent may keep its own copy."}
        </DialogDescription>
      </DialogHeader>
      <DialogAnswers>
        <Button variant="destructive" size="lg" onClick={remove}>
          Delete
        </Button>
      </DialogAnswers>
    </>
  )
}
