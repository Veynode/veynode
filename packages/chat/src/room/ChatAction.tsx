import { Button } from "@veynode/ui"
import type { ReactNode } from "react"

type ChatActionProps = {
  icon: ReactNode
  children: string
  onClick: () => void
  /** Not for now, such as while the agent works. It keeps its line: without that the talk would fall by as much. */
  away?: boolean | undefined
}

/** A button for the `action` of a `ChatRoom`, in the shape of the button to the end of the talk. */
export function ChatAction({ icon, children, onClick, away }: ChatActionProps) {
  return (
    // Its own slot, or the rules for buttons would shape and move it.
    <Button
      data-slot="chat-action"
      variant="ghost"
      size="lg"
      className={away ? "invisible" : undefined}
      onClick={onClick}
    >
      {icon}
      <span className="truncate">{children}</span>
    </Button>
  )
}
