import type { BenchTab } from "@veynode/protocol"
import { Spinner } from "@veynode/ui"

import { usePlace } from "../../data/node"
import { isPlaceHeld } from "../../data/nodes"
import { useChatOf } from "./use-chats-in"

/** What the chat in a tab does now, or that it was done unseen. */
export function ChatMark({
  sessionId,
  tab,
  isFront = false,
}: {
  sessionId: string
  tab: BenchTab
  /** The person sees it now. */
  isFront?: boolean
}) {
  const chat = useChatOf(sessionId, tab)
  const isKnown = isPlaceHeld(usePlace(sessionId))
  if (!chat || !isKnown) return null
  const { status, background, takeover, unseen } = chat
  const look = "grid size-4 flex-none place-items-center"
  if (status === "waiting" || takeover)
    return (
      <span className={look} role="img" aria-label="Waiting for you">
        <span data-state-dot="waiting" />
      </span>
    )
  if (status === "running" || background)
    return (
      <span className={look} role="img" aria-label="Working">
        <Spinner className="size-3.5" />
      </span>
    )
  if (!unseen || isFront) return null
  return (
    <span className={look} role="img" aria-label="Done, not opened yet">
      <span data-state-dot="done" />
    </span>
  )
}
