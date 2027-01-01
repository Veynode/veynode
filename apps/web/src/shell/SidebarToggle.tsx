import { useOfStack } from "@veynode/navigation/react"
import { Button, useSidebar } from "@veynode/ui"
import { PanelLeftIcon } from "lucide-react"

import { nodes, useOfNodes } from "../data/node"
import { isSession } from "../navigation"
import { Dot } from "./Dot"

/**
 * Shows the list and puts it away, at the top left of the page, on the line of its title, and at the same place on a list
 * that lies over the page. While it is away, a dot says that a chat other than the open one waits. `inert`: the list
 * lies over it.
 */
export function SidebarToggle({ inert = false }: { inert?: boolean }) {
  const { open, setOpen } = useSidebar()
  const here = useOfStack(({ stack }) => stack.find(isSession)?.params.sessionId)
  const waits = useOfNodes(
    () => !open && nodes.view().sessions.some(({ id, status }) => status === "waiting" && id !== here),
  )
  const label = open ? "Hide the sidebar" : "Show the sidebar"
  return (
    <div data-slot="sidebar-lead" data-sidebar-lead="" inert={inert}>
      <Button
        variant="ghost"
        size="icon"
        // No ground: a talk goes on under it. And it is no switch that is on: the list itself says that it is there.
        className="relative hover:bg-transparent aria-expanded:bg-transparent dark:hover:bg-transparent"
        aria-label={waits ? `${label}, a chat waits for you` : label}
        title={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <PanelLeftIcon />
        {waits && <Dot look="asks" className="absolute top-1 right-1" />}
      </Button>
    </div>
  )
}
