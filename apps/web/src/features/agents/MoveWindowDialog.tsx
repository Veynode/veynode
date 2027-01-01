import type { OverlayComponent } from "@veynode/navigation/react"
import { DialogHeader, DialogScroll, DialogTitle } from "@veynode/ui"
import { VirtualList } from "@veynode/virtual-list"
import { useSetAtom } from "jotai"
import { SquarePenIcon } from "lucide-react"

import { useSessions } from "../../data/node"
import { NEW_CHAT, unsent, useUnsent, windowIn } from "../../data/unsent"
import { useAppNavigator } from "../../navigation"
import { writesAtOnceAtom } from "../../shell/new-chat"
import { folderName } from "./folder-name"
import { ChatRow, samples } from "./PastChats"
import { SessionIcon } from "./SessionIcon"
import { useSessionLink } from "./session-link"
import { isArchived } from "./use-archive"

/** The chats that the window which was added last can go to instead. The overlay is about the chat that has it. */
export const MoveWindowDialog: OverlayComponent = ({ overlay, close }) => {
  const from = overlay.param ?? NEW_CHAT
  const sessions = useSessions()
  const [now] = useUnsent(from)
  const one = windowIn(now)
  const navigator = useAppNavigator()
  const linkTo = useSessionLink()
  const setWritesAtOnce = useSetAtom(writesAtOnceAtom)
  const chats = sessions
    .filter((chat) => chat.agent !== undefined && chat.id !== from && !isArchived(chat))
    .toSorted((a, b) => b.updatedAt - a.updatedAt)
  const move = (to: string) => {
    if (one) unsent.move(from, to, one)
    close()
    setWritesAtOnce(true)
    if (to === NEW_CHAT) navigator.to("/new")
    else navigator.navigate(linkTo(to))
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>{one ? `Move ${one.name} to` : "It is not in the message any more"}</DialogTitle>
      </DialogHeader>
      {one && (
        <DialogScroll className="in-data-[slot=dialog-content]:max-h-[min(26rem,50dvh)] px-3">
          {from !== NEW_CHAT && (
            <ChatRow icon={<SquarePenIcon className="size-5" />} title="New chat" onClick={() => move(NEW_CHAT)} />
          )}
          <VirtualList items={chats} samples={samples} height={(_chat, _width, by) => by.row}>
            {(chat) => (
              <ChatRow
                icon={<SessionIcon session={chat} size={20} />}
                title={chat.title}
                detail={folderName(chat.cwd)}
                path={chat.cwd}
                onClick={() => move(chat.id)}
              />
            )}
          </VirtualList>
        </DialogScroll>
      )}
    </>
  )
}
