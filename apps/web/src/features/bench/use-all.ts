import { useQuery } from "@tanstack/react-query"
import { isAbout, type Timeline } from "@veynode/chat/log"
import type { Params } from "@veynode/protocol"
import { useEffect, useMemo, useRef } from "react"

import { useOfSession } from "../../data/use-session"
import { partsAbout } from "./parts-about"
import { pickQuery } from "./queries"

type What = Params<"session/pick">["what"]

/**
 * A chat for what needs all of it that is about one thing: its page has only the last part of a long one. `ready`: all
 * of that is here. It is another one only when something of that is: what else is in it may be from before.
 */
export function useAll(sessionId: string, what: What): { all: Timeline; ready: boolean; error: Error | null } {
  // Of another chat it begins anew.
  const { pick, until } = useMemo(() => ({ sessionId, ...partsAbout(what) }), [sessionId, what])
  const { timeline, loaded } = useOfSession(sessionId, pick)
  const { earlier, cut, missing = 0 } = timeline
  /** All of it as it was last. When the page lets go of more, that is still here until the answer. */
  const last = useRef<{ sessionId: string; all: Timeline; from: Timeline }>(undefined)
  const known = last.current?.sessionId === sessionId ? last.current.all : undefined
  const knownTo = known ? Math.max(known.seq, until.get(last.current!.from) ?? 0) : 0
  // Nothing was said between the two that neither has: the node is not asked for it once more.
  const isKnown = known !== undefined && knownTo >= (cut ? missing : (earlier?.seq ?? 0) - 1)
  const isPart = earlier !== undefined || cut !== undefined
  const { data, error } = useQuery({ ...pickQuery(sessionId, timeline, what), enabled: isPart && !isKnown })
  const from = isKnown ? known : (data ?? known)
  // Of one whose end is left out, what came since is in neither.
  const seq = !cut ? timeline.seq : from === known ? knownTo : missing
  const all = useMemo(() => {
    if (!from || (!earlier && !cut)) return timeline
    const { items } = timeline
    const others = from.items.filter(isAbout[what])
    const end = cut ? (items.at(-1)?.seq ?? 0) : Number.POSITIVE_INFINITY
    return {
      ...timeline,
      seq,
      items: [
        ...others.filter(({ seq }) => earlier && seq < earlier.seq),
        ...items,
        ...others.filter(({ seq }) => seq > end),
      ],
    }
  }, [timeline, earlier, cut, seq, from, what])
  // Of one whose end is left out there may be more by now: until the answer it is as it was.
  const isAll = loaded && (!isPart || data !== undefined || isKnown || (cut !== undefined && known !== undefined))
  useEffect(() => {
    if (isAll) last.current = { sessionId, all, from: timeline }
  }, [isAll, sessionId, all, timeline])
  return { all, ready: isAll, error: isAll ? null : error }
}
