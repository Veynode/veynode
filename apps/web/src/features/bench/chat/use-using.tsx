import type { Using } from "@veynode/chat"
import { MousePointerClickIcon, SquareTerminalIcon } from "lucide-react"

import { useNodes, useOfSession, usePlace } from "../../../data/node"
import { type Place, placeKey } from "../../../data/nodes"
import { computerUsers } from "../../../shell/computer-use"
import { tell } from "../../../shell/tell"
import { TabIcon, titleOf } from "../look"
import { useShowAtWork } from "./use-at-work"
import { useIsInTalk } from "./watched-cards"

/**
 * What the agent uses now, unless the person sees it in the talk: the computers, each with what ends that, and the page or App, with the way to it: on a phone
 * it does not come up by itself. Or that another program is at work in the chat, and what is sent waits for that.
 */
export function useUsing(sessionId: string): Using[] {
  const { places } = useNodes()
  const own = usePlace(sessionId)
  const atWork = useShowAtWork(sessionId)
  const tab = atWork?.tab
  const isInTalk = useIsInTalk(sessionId, tab)
  const isElsewhere = useOfSession(sessionId, ({ state }) => state.worksElsewhere === true)
  const isShown = ({ view }: Place) =>
    tab?.kind === "desktop" ? view === own.view : tab?.kind === "screen" && tab.of === view.global?.session.id
  const computers = places
    .filter((place) => computerUsers(place).some((user) => user.sessionId === sessionId && !user.isBlocked))
    // Its card has what ends it, too.
    .filter((place) => !(isInTalk && isShown(place)))
    .map((place): Using => {
      const { node, isHere, name } = place
      return {
        id: placeKey(place),
        icon: <MousePointerClickIcon className="size-4 flex-none" />,
        name: isHere ? "this computer" : name,
        onShow: isShown(place) ? atWork?.show : undefined,
        onStop: () => void node.request("computer_use/stop", { sessionId }).then(() => {}, tell),
      }
    })
  if (isElsewhere)
    return [
      {
        id: "elsewhere",
        icon: <SquareTerminalIcon className="size-4 flex-none" />,
        name: "outside Veynode",
        words: "Working elsewhere. Messages wait.",
      },
    ]
  if (!atWork || !tab || isInTalk || tab.kind === "desktop" || tab.kind === "screen") return computers
  const icon = <TabIcon sessionId={sessionId} tab={tab} size={18} />
  return [...computers, { id: tab.id, icon, name: titleOf(sessionId, tab), onShow: atWork.show }]
}
