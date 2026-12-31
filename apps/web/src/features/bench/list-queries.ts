import { TAB_LIST_SINCE } from "@veynode/protocol"
import { queryOptions } from "@tanstack/react-query"

import { type Place, placeKey } from "../../data/nodes"

/** What the list of chats asks, apart from queries.ts, which brings all that reads a log with it. */

/** The agents that can be named, with their models. */
export const namedAgentsQuery = (place: Place) =>
  queryOptions({ queryKey: ["named-agents", placeKey(place)], queryFn: () => place.node.request("agent/named", {}) })

/** The tabs beside a session that need not be open here. Asked for each time: it is not told when they change. */
export const tabsQuery = (place: Place, sessionId: string) =>
  queryOptions({
    queryKey: ["tabs", sessionId],
    queryFn: () => place.node.request("bench/list", { sessionId }),
    enabled: place.view.status === "online" && place.view.protocol >= TAB_LIST_SINCE,
    staleTime: 0,
  })
