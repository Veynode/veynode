import { LOCALHOSTS_SINCE } from "@veynode/protocol"

import type { Place } from "../../data/nodes"
import { windowBridge } from "../../data/web"
import { openOutside } from "./links"

/** Whether a browser on the computer `here` can show what is at `localhost` on that other one. */
export const canBring = (here: Place | undefined, there: Place): here is Place =>
  here !== undefined &&
  there.device !== undefined &&
  !here.isControlled &&
  here.view.controlled === undefined &&
  [here, there].every(({ view }) => view.status === "online" && view.protocol >= LOCALHOSTS_SINCE)

/** Has a page at `localhost` on that computer at `localhost` here too, and opens it in the browser. */
export async function bringHere(here: Place, there: Place, url: string, sessionId: string): Promise<void> {
  // A browser opens a tab only just after a press, and first it takes a moment. The window of Veynode has no such rule.
  const tab = windowBridge() ? null : window.open("", "_blank")
  try {
    const { url: address } = await here.node.request("localhost/open", { computer: there.device!, url, sessionId })
    if (!tab) return openOutside(address)
    tab.opener = null
    tab.location.replace(address)
  } catch (error) {
    tab?.close()
    throw error
  }
}
