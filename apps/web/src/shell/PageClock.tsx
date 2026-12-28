import { IsSeenContext } from "@veynode/chat"
import { usePageShown } from "@veynode/navigation/react"
import type { ReactNode } from "react"

/** The times in it stand still while its page is under another one. Alone, so that only they are drawn anew then. */
export const PageClock = ({ children }: { children: ReactNode }) => (
  <IsSeenContext value={usePageShown()}>{children}</IsSeenContext>
)
