import type { BenchTab, Session } from "@veynode/protocol"
import type { ComponentProps, ReactNode } from "react"

import { usePlace } from "../../data/node"
import { useOfSession } from "../../data/use-session"
import { BesideContext, type Besides } from "./beside"
import { contentOf, type FromAbove } from "./kinds"
import { useLinks } from "./links"
import { TabPanel } from "./grid/TabPanel"
import { TabBar } from "./TabBar"
import { useGit } from "./use-git"

/** The bench, or a part of it: its tabs, and under them the one in front. */
export function BenchPane({
  id,
  session,
  tabs,
  front,
  fromAbove,
  notice,
  empty,
  onUse,
  besides,
  ...bar
}: {
  id: number
  session: Session
  tabs: BenchTab[]
  front: BenchTab | undefined
  fromAbove: FromAbove
  notice: ReactNode
  /** Where no tab is in front, or a blank one. */
  empty: ReactNode
  /** The person does something in it. */
  onUse: () => void
  /** What is next to it, where there is room. */
  besides: Besides | undefined
} & Omit<ComponentProps<typeof TabBar>, "about" | "tabs" | "active">) {
  const { node } = usePlace(session.id)
  const atWork = useOfSession(session.id, ({ state }) => state.atWork ?? undefined)
  const changes = useGit(
    session.id,
    tabs.some(({ id }) => id === "git"),
  )?.uncommitted.total
  return (
    <div
      data-pane={id}
      className="flex min-h-0 min-w-0 flex-1 flex-col"
      onPointerDownCapture={onUse}
      onFocusCapture={onUse}
      onClick={useLinks(session.id)}
    >
      {/* An empty session begins as a page. On a phone the way back is there. */}
      {(tabs.length > 0 || !session.onlyTabs || bar.back) && (
        <TabBar
          {...bar}
          onUse={onUse}
          atWork={atWork}
          about={session.id}
          tabs={tabs.map((tab) => ({
            key: tab.id,
            sessionId: session.id,
            tab,
            count: tab.id === "git" ? changes : undefined,
          }))}
          active={front?.id}
        />
      )}
      {notice}
      <div
        data-content=""
        className="flex min-h-0 flex-1 flex-col"
        // Not in the row of tabs: who goes from this one to another there may never have wanted it.
        onPointerDownCapture={() => front && node.keepTab(session.id, front.id)}
      >
        {front && front.kind !== "blank" ? (
          <TabPanel key={front.id} sessionId={session.id} tab={front}>
            <BesideContext value={besides}>{contentOf(front, session, fromAbove)}</BesideContext>
          </TabPanel>
        ) : (
          empty
        )}
      </div>
    </div>
  )
}
