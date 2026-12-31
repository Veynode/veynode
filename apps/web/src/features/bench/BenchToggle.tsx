import { useStackState } from "@veynode/navigation/react"
import { Button, IconSwap } from "@veynode/ui"
import { PanelRightIcon } from "lucide-react"

import { useOfSession } from "../../data/use-session"
import { isBench, sessionPages, useAppNavigator } from "../../navigation"
import { useHop } from "../../shell/use-hop"
import { TabCount } from "./TabCount"
import { useTabCount } from "./use-tabs"

/**
 * Opens the bench and closes it. It is always at the end of the session's title, after its menu. Where the bench covers
 * the session, the bench has one too. It says how many tabs are there, if there are any. It has no ground, neither while
 * the bench is open nor under the pointer: the title lies over the talk, and a grey one would cover the bubbles.
 */
export function BenchToggle({ sessionId }: { sessionId: string }) {
  const navigator = useAppNavigator()
  const { stack } = useStackState()
  const count = useTabCount(sessionId)
  const isLoaded = useOfSession(sessionId, (view) => view.loaded)
  const icon = useHop(isLoaded ? count : undefined)
  const page = stack.find(isBench)
  const toggle = () => {
    if (page) return void navigator.up({ from: page })
    navigator.to(sessionPages.bench, { sessionId })
  }
  return (
    <Button
      variant="ghost"
      size="icon"
      className="flex-none hover:bg-transparent dark:hover:bg-transparent"
      aria-label={count > 0 ? `Bench, ${count} ${count === 1 ? "tab" : "tabs"}` : "Bench"}
      aria-pressed={page !== undefined}
      onClick={toggle}
    >
      <span ref={icon} className="grid place-items-center">
        <IconSwap
          shown={count > 0 ? "tabs" : "none"}
          // As the last tab closes, its number shrinks away as it was, and not as a 0.
          icons={{ tabs: <TabCount count={count || 1} />, none: <PanelRightIcon /> }}
        />
      </span>
    </Button>
  )
}
