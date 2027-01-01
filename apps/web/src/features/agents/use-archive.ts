import type { BenchTab, Session } from "@veynode/protocol"
import { toast } from "@veynode/ui"

import { nodes, usePlace } from "../../data/node"
import type { Place } from "../../data/nodes"
import { useAppNavigator } from "../../navigation"
import { connected } from "../../shell/connected"
import { tell } from "../../shell/tell"
import { useLeaveSession } from "./session-link"
import { taken } from "./taken"

export const isArchived = ({ archivedAt }: Session): boolean => archivedAt !== undefined

async function archive({ id }: Session, archived: boolean): Promise<boolean> {
  const { node: there } = nodes.of(id)
  if (!connected(there)) return false
  try {
    await there.request("session/archive", { sessionId: id, archived })
    return true
  } catch (error) {
    tell(error as Error)
    return false
  }
}

export const unarchive = (session: Session): void => void archive(session, false)

/** It works, or waits for the person: that has to be seen. */
export const isBusy = ({ status, takeover }: Session): boolean => status !== "idle" || takeover !== undefined

/** The terminals beside a chat whose shells would end with it. */
export const shellsBeside = ({ node }: Pick<Place, "node">, { id }: Session): BenchTab[] =>
  node
    .view()
    .running?.find(({ sessionId }) => sessionId === id)
    ?.tabs.filter((tab) => tab.kind === "terminal" && !tab.ended) ?? []

/** Puts a chat away at once, with Undo. Says whether it did. */
export function useArchiveNow() {
  const leave = useLeaveSession()
  return (session: Session) =>
    archive(session, true).then((isDone) => {
      if (!isDone) return false
      leave(session.id)
      taken("archived")
      toast.undo(
        "Chat archived",
        () => unarchive(session),
        () => {},
        { sticker: "archive", detail: session.title },
      )
      return true
    })
}

/** Puts a chat away, and asks first when a terminal beside it would end. Says whether it is away now. */
export function useArchiving() {
  const navigator = useAppNavigator()
  const now = useArchiveNow()
  return async (session: Session): Promise<boolean> => {
    if (shellsBeside(nodes.of(session.id), session).length === 0) return now(session)
    navigator.openOverlay("archive-chat", { param: session.id })
    return false
  }
}

/** Puts a chat away, or takes it back. Undefined for a terminal, whose shell goes on, and until its computer was heard of. */
export function useArchive(session: Session | undefined) {
  const { view } = usePlace(session?.id ?? "")
  const put = useArchiving()
  if (session?.agent === undefined || !view.understood) return undefined
  if (isArchived(session)) return { isArchived: true, isBusy: false, change: () => unarchive(session) }
  return { isArchived: false, isBusy: isBusy(session), change: () => void put(session) }
}
