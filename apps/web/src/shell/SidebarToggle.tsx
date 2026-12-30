import { useStackState } from "@veynode/navigation/react"
import { Button, useSidebar } from "@veynode/ui"
import { PanelLeftIcon } from "lucide-react"

import { useNodes } from "../data/node"
import { isSession } from "../navigation"
import { Dot } from "./Dot"

/**
 * Shows the list and puts it away. While it is away, a dot says that a chat other than the open one waits. `isLow`: the
 * list is there, and the sheet beside it, or the list itself over the page, begins that much further down.
 */
export function SidebarToggle({ isLow }: { isLow: boolean }) {
  const { open, setOpen } = useSidebar()
  const { sessions } = useNodes()
  const here = useStackState().stack.find(isSession)?.params.sessionId
  const waits = !open && sessions.some(({ id, status }) => status === "waiting" && id !== here)
  const label = open ? "Hide the sidebar" : "Show the sidebar"
  return (
    <Button
      variant="ghost"
      size="icon"
      // It is no switch that is on: the list itself says that it is there.
      className="aria-expanded:bg-transparent aria-expanded:hover:bg-muted"
      data-sidebar-toggle={isLow ? "low" : ""}
      aria-label={waits ? `${label}, a chat waits for you` : label}
      title={label}
      aria-expanded={open}
      onClick={() => setOpen(!open)}
    >
      <PanelLeftIcon />
      {waits && <Dot look="asks" className="absolute top-1 right-1" />}
    </Button>
  )
}
