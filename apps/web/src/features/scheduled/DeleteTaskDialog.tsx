import { useMutation } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import { Button, DialogAnswers, DialogDescription, DialogHeader, DialogTitle, shred } from "@veynode/ui"
import { useRef, useState } from "react"

import { useNodes } from "../../data/node"
import { nodeMutation } from "../../data/queries"
import { useAppNavigator } from "../../navigation"
import { AgentIcon } from "../../shell/AgentIcon"
import { Missing } from "../../shell/Missing"
import { scheduledOn } from "../../shell/scheduled"

/** Asks before a task is deleted. */
export const DeleteTaskDialog: OverlayComponent = ({ overlay, close }) => {
  const navigator = useAppNavigator()
  const { places } = useNodes()
  const found = scheduledOn(places).find(({ task }) => task.id === overlay.param)
  // It is still named while the dialog leaves.
  const [last, setLast] = useState(found)
  if (found && found !== last && found.task !== last?.task) setLast(found)
  const title = useRef<HTMLHeadingElement>(null)
  const ticket = useRef<HTMLDivElement>(null)
  const remove = useMutation({
    ...nodeMutation("scheduled/remove", last?.place.node),
    onSuccess: () => {
      if (ticket.current && title.current) shred(ticket.current, title.current.getBoundingClientRect())
      close()
      const page = navigator.getState().stack.find((entry) => entry.params.taskId === overlay.param)
      if (page) navigator.up({ from: page })
    },
  })
  if (!last) return <Missing>This task was deleted</Missing>
  return (
    <>
      <DialogHeader>
        <DialogTitle ref={title} className="line-clamp-2 wrap-anywhere">
          Delete “{last.task.name}”?
        </DialogTitle>
        <DialogDescription>
          {last.task.chat === undefined
            ? "What came of it goes too, but for the chats that you went on with."
            : "The chat it goes on in stays."}{" "}
          This cannot be undone.
        </DialogDescription>
      </DialogHeader>
      {/* What goes through the shredder. */}
      <div ref={ticket} hidden>
        <span className="flex items-center gap-2.5">
          <AgentIcon agent={last.task.agent} size="row" />
          <span className="truncate text-sm font-medium">{last.task.name}</span>
        </span>
      </div>
      <DialogAnswers>
        <Button
          variant="destructive"
          size="lg"
          busy={remove.isPending}
          onClick={() => remove.mutate({ id: last.task.id })}
        >
          Delete
        </Button>
      </DialogAnswers>
    </>
  )
}
