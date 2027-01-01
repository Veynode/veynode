import { usePlaceWith } from "../../../data/node"
import { Empty } from "../../../shell/Page"
import type { Tab } from "../look"
import { TerminalTab } from "./TerminalTab"

/** A terminal that the agent has on another computer. This device asks that one for it, and not the chat's computer. */
export function FarTerminalTab({ tab }: { tab: Tab<"far_terminal"> }) {
  const place = usePlaceWith(tab.of)
  const there = place?.view.global
  if (!there) return <Empty title={`${tab.name} is not connected`} sticker="terminal" state="gone" />
  const terminal = there.bench.tabs.find(({ id }) => id === tab.terminal)
  if (terminal?.kind !== "terminal")
    return <Empty title={`This terminal was closed on ${place.name}`} sticker="terminal" state="gone" />
  return <TerminalTab session={there.session} tab={terminal} />
}
