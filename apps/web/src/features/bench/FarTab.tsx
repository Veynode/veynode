import type { BenchTab, Session } from "@veynode/protocol"
import { type ReactNode, useMemo } from "react"

import { usePlaceWith } from "../../data/node"
import { Empty } from "../../shell/Page"
import { FarContext } from "./far"
import type { Tab } from "./look"

/**
 * A terminal or a web page on another computer. This device asks that one for it, and not the chat's computer. `draw`: as
 * in the Tabs of that one.
 */
export function FarTab({
  tab,
  chat,
  draw,
}: {
  tab: Tab<"far" | "far_terminal">
  chat: Session
  draw: (tab: BenchTab, session: Session) => ReactNode
}) {
  const { id, of, name } = tab
  const place = usePlaceWith(of)
  const there = place?.view.global
  const far = useMemo(() => ({ chat, tab: id, of, name }), [chat, id, of, name])
  const isWeb = tab.kind === "far" && tab.is === "web"
  const sticker = isWeb ? "globe" : "terminal"
  if (!there) return <Empty title={`${name} is not connected`} sticker={sticker} state="gone" />
  const its = there.bench.tabs.find((one) => one.id === (tab.kind === "far" ? tab.tab : tab.terminal))
  if (!its)
    return (
      <Empty title={`This ${isWeb ? "page" : "terminal"} was closed on ${place.name}`} sticker={sticker} state="gone" />
    )
  return <FarContext value={far}>{draw(its, there.session)}</FarContext>
}
