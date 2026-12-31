import { usePage } from "@veynode/navigation/react"
import { HOSTS_SINCE } from "@veynode/protocol"
import { useEffect } from "react"

import { usePlace } from "../../../data/node"
import { useIsVisible } from "../../../shell/use-visible"
import { assign } from "../assign"
import { hostHere } from "../web/here"
import { showsPages } from "../web/use-page"

/**
 * While the window of `vn desktop` shows this chat, it has the pages of its agent from their start: the person sees them
 * as they are, and one whose tab they open is not loaded anew under the agent's hands.
 * `isBeside`: it is in a tab of another chat, whose pages those of its agent are.
 */
export function useHost(sessionId: string, isBeside: boolean): void {
  const { active } = usePage()
  const isVisible = useIsVisible()
  const { node, view, isHere } = usePlace(sessionId)
  const hosts =
    !isBeside && active && isVisible && showsPages(isHere) && view.status === "online" && view.protocol >= HOSTS_SINCE
  useEffect(() => {
    if (!hosts) return
    assign(node.web, { onWanted: (of, id, url) => hostHere(node, of, { id, url }) })
    const say = (sessionId: string | null) => void node.request("web/host", { sessionId }).catch(() => {})
    say(sessionId)
    return () => {
      assign(node.web, { onWanted: undefined })
      say(null)
    }
  }, [hosts, node, sessionId])
}
