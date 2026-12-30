import { WatchedCard as Card } from "@veynode/chat"
import { useAtomValue } from "jotai"

import { usePlace } from "../../../data/node"
import { useOfSession } from "../../../data/use-session"
import { TabIcon, titleOf } from "../look"
import { useBringTab, useOpenTab } from "../use-tabs"
import { useIsUsed, watchedCardsAtom, type WatchedTab } from "./watched-cards"

/** That the agent used a page or a screen, in the talk, and the way to it: how it looks is in the window over the talk. */
export function WatchedCard({ sessionId, id }: { sessionId: string; id: string }) {
  const card = useAtomValue(watchedCardsAtom)[sessionId]?.find((one) => one.id === id)
  return card && <CardOf sessionId={sessionId} tab={card.tab} />
}

function CardOf({ sessionId, tab: first }: { sessionId: string; tab: WatchedTab }) {
  const own = usePlace(sessionId)
  const there = useOfSession(sessionId, ({ state }) => state.bench.tabs.find((tab) => tab.id === first.id))
  const tab = there?.kind === first.kind ? (there as WatchedTab) : first
  const isUsed = useIsUsed(sessionId, tab.id)
  const bring = useBringTab(sessionId)
  const openTab = useOpenTab(sessionId)
  const onOpen = () => {
    if (there) bring()(tab.id)
    else if (tab.kind === "web") openTab({ kind: "web", url: tab.url })
    else if (tab.kind === "desktop") openTab({ kind: "desktop" })
    else openTab({ kind: "screen", of: tab.of, name: tab.name })
  }
  return (
    <Card
      icon={<TabIcon sessionId={sessionId} tab={tab} size={20} />}
      title={tab.kind === "desktop" ? own.name : titleOf(sessionId, tab)}
      detail={isUsed ? "In use" : undefined}
      onOpen={onOpen}
    />
  )
}
