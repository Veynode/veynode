import type { OverlayComponent } from "@veynode/navigation/react"
import { DialogHeader, DialogScroll, DialogTitle } from "@veynode/ui"

import { usePlace, usePlaces, useSessions } from "../../data/node"
import { MOVE_TO_CHAT, tabIn } from "../bench/tab-menu"
import { canTake } from "../bench/send-tab"
import { useSendTab } from "../bench/use-send-tab"
import { ChatChoices } from "./ChatChoices"
import { isArchived } from "./use-archive"

/** The chats a tab can go to: those of its computer, and for a screen those of all, the last used first. The overlay is about `<session>:<tab>`. */
export const MoveTabDialog: OverlayComponent = ({ overlay, close }) => {
  const { sessionId, tabId } = tabIn(overlay.param)
  const places = usePlaces()
  const sessions = useSessions()
  const { name, node } = usePlace(sessionId)
  const tab = node.tabsOf(sessionId).find(({ id }) => id === tabId)
  const send = useSendTab()
  const chats = sessions.filter((chat) => tab && !isArchived(chat) && canTake(sessionId, tab, chat.id))
  const move = (to: string) => {
    close()
    if (tab) send(sessionId, tab, to)
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>{MOVE_TO_CHAT}</DialogTitle>
      </DialogHeader>
      <DialogScroll className="in-data-[slot=dialog-content]:max-h-[min(26rem,50dvh)] px-3">
        {chats.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {places.length > 1 ? `There are no chats on ${name} it can go to` : "There are no other chats"}
          </p>
        ) : (
          <ChatChoices chats={chats} onChoose={move} />
        )}
      </DialogScroll>
    </>
  )
}
