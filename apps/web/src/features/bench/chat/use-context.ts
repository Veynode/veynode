import { useQuery } from "@tanstack/react-query"
import type { Session } from "@veynode/protocol"

import { contextQuery } from "../queries"
import { useQuota } from "../use-quota"

/** What fills the context of a chat, and what is left of its account: read each time the person wants to see it. */
export function useContextReport(session: Session) {
  const context = useQuery(contextQuery(session))
  const quota = useQuota(session, false)
  return {
    details: context.data,
    failed: context.isPaused || (context.isError && !context.isFetching),
    // Nothing is said of them when they cannot be read: the context is what was asked for.
    limits: quota.limits,
    limitsNote: quota.note,
    onOpen: () => {
      void context.refetch()
      void quota.read().catch(() => {})
    },
  }
}
