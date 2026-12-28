import { useQueries } from "@tanstack/react-query"
import type { PastSession } from "@veynode/protocol"
import { useEffect, useState } from "react"

import type { Place } from "../../data/nodes"
import { historyQuery } from "./queries"

/** Enough to find the folders the person works in. */
const LOOKED_AT = 40
/** An agent that takes longer is not waited for. */
const WAIT_MS = 10_000

export type EarlierChat = PastSession & { agent: string }

/**
 * What these agents were last asked elsewhere, such as in a terminal: the last used first. An agent that does not tell
 * has none. `isReading`: more may come, and take the place of what is there.
 */
export function useEarlier(place: Place, agents: string[]): { chats: EarlierChat[]; isReading: boolean } {
  const all = useQueries({ queries: agents.map((agent) => historyQuery(place, agent, "", LOOKED_AT)) })
  const [isLate, setLate] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), WAIT_MS)
    return () => clearTimeout(timer)
  }, [])
  return {
    chats: all
      .flatMap(({ data }, i) => (data?.sessions ?? []).map((chat) => ({ ...chat, agent: agents[i]! })))
      .toSorted((a, b) => b.updatedAt - a.updatedAt),
    isReading: !isLate && all.some(({ data, isPending }) => isPending || data?.reading === true),
  }
}
