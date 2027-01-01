import { SettingButton } from "@veynode/chat"
import { HistoryIcon } from "lucide-react"

import type { Place } from "../../data/nodes"
import { useAppNavigator } from "../../navigation"
import { usePastChats } from "./PastChats"

/** The way to the chats an agent has from elsewhere. It is gone once that is known to have none, which is looked up if `isAsked`. */
export function PastChatsButton({ place, agent, isAsked }: { place: Place; agent: string; isAsked: boolean }) {
  const navigator = useAppNavigator()
  const { found } = usePastChats(place, agent, 1, "", isAsked)
  if (isAsked ? !found?.sessions.length : found?.sessions.length === 0) return null
  return (
    <SettingButton
      className="gap-1.5"
      onClick={() =>
        navigator.openOverlay("history", { param: place.id === undefined ? agent : `${agent}:${place.id}` })
      }
    >
      <HistoryIcon />
      Continue an earlier chat
    </SettingButton>
  )
}
