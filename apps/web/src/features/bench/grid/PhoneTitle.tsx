import type { BenchTab } from "@veynode/protocol"
import { Button } from "@veynode/ui"
import { type ReactNode, useRef } from "react"

import { useAppNavigator } from "../../../navigation"
import { TabIcon, useTitles } from "../look"
import { TabCount } from "../TabCount"
import { useChatsIn } from "../use-chats-in"
import { lookAhead, lookNow } from "./sights"

type Tab = { key: string; sessionId: string; tab: BenchTab; count?: number | undefined }

/** So far a finger goes along the title to turn to the tab beside it. */
const TURN = 40

/** Opens the grid. `about`: the chat, or none for Global. */
function useOpenGrid(about: string | undefined) {
  const navigator = useAppNavigator()
  return () => {
    // The picture of the tab in front is there first. With a finger it is since that came down.
    lookNow()
    if (navigator.getState().overlays.length === 0) navigator.openOverlay("tabs", { param: about })
  }
}

/** On a phone, in place of the row of tabs, which has room for one there: the tab in front, and how many there are. */
export function PhoneTitle({
  label,
  about,
  tabs,
  active,
  onSelect,
  children,
}: {
  /** What the page is called while no tab is in it. */
  label: string
  about: string | undefined
  tabs: Tab[]
  active: string | undefined
  onSelect: (key: string) => void
  /** The + button. */
  children: ReactNode
}) {
  const openGrid = useOpenGrid(about)
  const from = useRef<number>(undefined)
  const isTurned = useRef(false)
  const at = tabs.findIndex(({ key }) => key === active)
  const front = tabs[at]
  const [title] = useTitles(front ? [front] : [])
  const chats = useChatsIn(about ?? "")
  const isAsked = chats.some(
    ({ id, status, takeover }) =>
      (status === "waiting" || takeover) && !(front?.tab.kind === "chat" && front.tab.sessionId === id),
  )
  return (
    <>
      <div
        className="min-w-0 flex-1 touch-pan-y"
        onPointerDown={(e) => {
          from.current = e.clientX
          isTurned.current = false
        }}
        onPointerMove={(e) => {
          if (from.current === undefined || Math.abs(e.clientX - from.current) < TURN) return
          const next = tabs[at + (e.clientX < from.current ? 1 : -1)]
          from.current = undefined
          isTurned.current = true
          if (front && next) onSelect(next.key)
        }}
        onPointerUp={() => (from.current = undefined)}
        onPointerCancel={() => (from.current = undefined)}
      >
        {!front && <h1 className="truncate px-2 font-semibold">{label}</h1>}
        {front && (
          <Button
            variant="ghost"
            className="max-w-full justify-start gap-2 px-2 font-medium select-none"
            aria-label={`${title}, all tabs`}
            onPointerDown={lookAhead}
            onClick={() => !isTurned.current && openGrid()}
          >
            <TabIcon sessionId={front.sessionId} tab={front.tab} size={20} />
            <span className="truncate">{title}</span>
            {front.count ? (
              <span className="text-sm font-normal text-muted-foreground tabular-nums">{front.count}</span>
            ) : null}
          </Button>
        )}
      </div>
      {tabs.length > 0 && (
        <>
          {children}
          <Button
            variant="ghost"
            size="icon"
            className="relative flex-none"
            aria-label={`All tabs, ${tabs.length}${isAsked ? ", a chat waits for you" : ""}`}
            onPointerDown={lookAhead}
            onClick={openGrid}
          >
            <TabCount count={tabs.length} />
            {isAsked && <span data-state-dot="waiting" className="absolute top-1 right-1" />}
          </Button>
        </>
      )}
    </>
  )
}
