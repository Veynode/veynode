import type { Session } from "@veynode/protocol"
import { useEffect, useEffectEvent } from "react"

import { useFileDraft } from "../../../data/file-drafts"
import type { Tab } from "../look"
import { keepFile } from "../use-tabs"

/** Who writes in a file that was only looked at wants its tab. */
export function KeepsChanged({ session, tab }: { session: Session; tab: Tab<"file"> }) {
  const isChanged = useFileDraft(session.id, tab.path).draft !== undefined
  const keep = useEffectEvent(() => keepFile(session.id, tab))
  useEffect(() => {
    if (isChanged) keep()
  }, [isChanged])
  return null
}
