import type { Session } from "@veynode/protocol"

import { nodes } from "../../../data/node"
import { finds, openFindAt } from "./finding"
import { goToEntry } from "./go-to-entry"

/** Has the page of a chat open at a message that was found with these words, and looks for them there. `takesKeys`: in the bar. */
export function findAt(session: Session, text: string, seq: number, takesKeys: boolean) {
  const { id: sessionId } = session
  const place = nodes.of(sessionId)
  const can = finds(place, session)
  if (can) openFindAt(sessionId, text, seq, takesKeys)
  // In a chat that is open the bar goes there.
  if (!can || !place.node.isOpen(sessionId)) void goToEntry(sessionId, seq)
}
