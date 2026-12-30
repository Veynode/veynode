import { Spinner } from "@veynode/ui"

import { useNode } from "../data/node"
import { later } from "./later"

/**
 * Whether this computer's node is not there, and was not since the page came: it may never have been started. Or it is
 * there, and does not let this browser in.
 */
export function useNeverStarted(): boolean {
  const { status, name } = useNode()
  // It has a name as soon as it was heard of.
  return status === "locked" || (status === "offline" && name === "")
}

/** Most pages never need it, and the first script has no room for it. */
export const StartVeynode = later(
  async () => (await import("./StartVeynode")).StartVeynode,
  <Spinner className="m-auto" />,
)
