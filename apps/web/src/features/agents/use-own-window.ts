import type { Session } from "@veynode/protocol"

import { windowBridge } from "../../data/web"
import { useSessionLink } from "./session-link"

/** Shows a chat in a window of its own. Undefined in a browser, which has that for every link. */
export function useOwnWindow(session: Session | undefined): (() => void) | undefined {
  const linkTo = useSessionLink()
  const bridge = windowBridge()
  if (!session || !bridge) return undefined
  return () => bridge.openWindow(linkTo(session.id), session.id)
}
