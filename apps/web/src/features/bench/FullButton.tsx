import { Button, IconSwap } from "@veynode/ui"
import { MaximizeIcon, MinimizeIcon } from "lucide-react"

/** At the end of the tabs, on a wide screen: gives them all of it, and ends that. */
export function FullButton({ on, toggle }: { on: boolean; toggle: () => void }) {
  const label = on ? "Leave full screen" : "Full screen"
  return (
    <Button variant="ghost" size="icon" className="flex-none" aria-label={label} title={label} onClick={toggle}>
      <IconSwap shown={on ? "leave" : "enter"} icons={{ enter: <MaximizeIcon />, leave: <MinimizeIcon /> }} />
    </Button>
  )
}
