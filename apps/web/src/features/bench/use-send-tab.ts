import type { BenchTab } from "@veynode/protocol"

import { nodes } from "../../data/node"
import { isBench, sessionPages, useAppNavigator } from "../../navigation"
import { connected } from "../../shell/connected"
import { tell } from "../../shell/tell"
import { sendTab } from "./send-tab"

/** Apart from use-tabs.ts, as the list of chats needs this and not what reads a session. */
/** Takes a tab from its session, or from Global, to a chat, and goes there. */
export function useSendTab() {
  const navigator = useAppNavigator()
  return (from: string, tab: BenchTab, to: string) => {
    const { node } = nodes.of(from)
    if (!connected(node)) return
    const go = (id: string) => {
      const { stack } = navigator.getState()
      const isThere = stack.some(({ params }) => params.sessionId === to)
      const replace = isThere && stack.some(isBench)
      navigator.to(sessionPages.bench, { sessionId: to }, { search: { tab: id }, replace })
    }
    const sent = sendTab(from, tab, to)
    // On another computer it is a new one, which has yet to be there.
    if (nodes.of(to).node !== node) return void sent.then(go).catch(tell)
    sent.catch(tell)
    go(tab.id)
  }
}
