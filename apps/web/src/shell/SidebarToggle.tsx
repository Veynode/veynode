import { Button, useSidebar } from "@veynode/ui"
import { PanelLeftIcon } from "lucide-react"

/**
 * Shows the list and puts it away, for a finger: that has no key for it, and does not find the edge. `isLow`: the page
 * beside the list is a sheet, and its line is that much further down.
 */
export function SidebarToggle({ isLow }: { isLow: boolean }) {
  const { open, setOpen } = useSidebar()
  return (
    <Button
      variant="ghost"
      size="icon"
      data-sidebar-toggle={isLow ? "low" : ""}
      aria-label={open ? "Hide the sidebar" : "Show the sidebar"}
      aria-expanded={open}
      onClick={() => setOpen(!open)}
    >
      <PanelLeftIcon />
    </Button>
  )
}
