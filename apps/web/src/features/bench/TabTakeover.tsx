import { useMode, usePage } from "@veynode/navigation/react"
import type { Session } from "@veynode/protocol"

import { TakeoverNotice } from "../../shell/TakeoverNotice"
import { useAskedIn } from "./use-chats-in"

/** Over the terminal or the page in which the agent wants the person to do something: a keyboard would cover it under that. */
export function TabTakeover({ session, tabId }: { session: Session; tabId: string }) {
  const { goBack } = usePage()
  const phone = useMode() === "stack"
  const asked = useAskedIn(session, tabId)
  if (!asked) return null
  // Beside the conversation the person sees how it goes on.
  return <TakeoverNotice session={asked} onSettled={phone ? goBack : undefined} />
}
