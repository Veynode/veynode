import { Button, Notice } from "@veynode/ui"

import { useOften, usePlace } from "../../../data/node"
import { isPlaceHeld } from "../../../data/nodes"
import { useBenchTabs, useBringTab } from "../use-tabs"

/**
 * Another chat in the tabs of this one waits for an answer, and is not in front.
 */
export function SideChatNotice({ sessionId, className }: { sessionId: string; className: string }) {
  const place = usePlace(sessionId)
  const sides = useOften(place, (view) => view.sides)
  const { tabs, panes, front } = useBenchTabs(sessionId)
  const bringTab = useBringTab(sessionId)
  // Nobody knows it without the node.
  if (!isPlaceHeld(place)) return null
  const waiting = tabs.find(
    (tab) =>
      tab.kind === "chat" &&
      sides.some((side) => side.id === tab.sessionId && (side.status === "waiting" || side.takeover)),
  )
  const isSeen = front && panes.some((pane) => pane.front?.id === waiting?.id)
  if (!waiting || isSeen) return null
  const chat = sides.find((side) => waiting.kind === "chat" && side.id === waiting.sessionId)
  const name = chat?.full && chat.title
  return (
    <Notice className={className}>
      <span className="min-w-0 flex-1 truncate">{name ? `“${name}”` : "A side chat"} is waiting for your answer</span>
      <Button size="sm" onClick={() => bringTab()(waiting.id)}>
        Show
      </Button>
    </Notice>
  )
}
