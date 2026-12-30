import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query"
import type { QuotaLimit, Results, Session } from "@veynode/protocol"
import { useCallback } from "react"

import { usePlace } from "../../data/node"
import { type Place, placeKey } from "../../data/nodes"

const EACH_MS = 60_000

/** The account is the same for all chats of an agent on a computer. `wake`: its agent is started for it. */
export const quotaQuery = (place: Place, { id: sessionId, agent }: Session, wake: boolean) =>
  queryOptions({
    queryKey: ["quota", placeKey(place), agent],
    queryFn: async ({ client, queryKey }) => {
      const now = await place.node.request("session/quota", { sessionId, wake })
      // What another chat heard last is still the best there is, also that the agent does not tell.
      const known = client.getQueryData<Results["session/quota"]>(queryKey)
      return now === "asleep" && known !== undefined ? known : now
    },
    staleTime: EACH_MS,
  })

/**
 * Claude counts a chat here as run by its Agent SDK, and that uses up the 5 hours of a subscription about twice as fast:
 * https://github.com/anthropics/claude-code/issues/97074. Whoever pays by the token has no such limit.
 */
const quotaNote = (agent: string | undefined, limits: QuotaLimit[] | null | undefined) =>
  agent === "claude" && limits?.some(({ name }) => name.startsWith("5-hour limit"))
    ? "Claude chats here may use your 5-hour limit about twice as fast as claude in a terminal."
    : undefined

/**
 * What is left of the account a session's agent runs on. Null: nothing is to be said of it. Undefined: it is not known
 * yet. `watch`: it is read now and then, but no agent is started for that: `asleep` is then what there is to say, and
 * `read` starts it. That fails when the agent does.
 */
export function useQuota(session: Session, watch: boolean) {
  const place = usePlace(session.id)
  const queries = useQueryClient()
  const tells = place.view.understood && session.agent !== undefined
  const { data, isError, isPaused, isFetching } = useQuery({
    ...quotaQuery(place, session, false),
    enabled: tells && watch && place.view.status === "online",
    refetchInterval: EACH_MS,
  })
  const read = useCallback(async () => {
    if (!tells) return
    const query = quotaQuery(place, session, true)
    // One that wakes nobody may be on its way.
    await queries.cancelQueries({ queryKey: query.queryKey })
    await queries.fetchQuery({ ...query, staleTime: 0 })
  }, [queries, place, session, tells])
  const asleep = data === "asleep"
  const limits = asleep ? undefined : data
  return {
    limits: !tells || (limits === undefined && (isError || isPaused)) ? null : limits,
    note: quotaNote(session.agent, limits),
    asleep,
    isFetching,
    read,
  }
}
