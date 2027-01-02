import type { Session } from "@veynode/protocol"
import { VirtualList } from "@veynode/virtual-list"

import { folderName } from "./folder-name"
import { ChatRow, samples } from "./PastChats"
import { SessionIcon } from "./SessionIcon"

/** Chats of which one is chosen, the one used last first. */
export const ChatChoices = ({ chats, onChoose }: { chats: Session[]; onChoose: (id: string) => void }) => (
  <VirtualList
    items={chats.toSorted((a, b) => b.updatedAt - a.updatedAt)}
    samples={samples}
    height={(_chat, _width, by) => by.row}
  >
    {(chat) => (
      <ChatRow
        icon={<SessionIcon session={chat} size={20} />}
        title={chat.title}
        detail={folderName(chat.cwd)}
        path={chat.cwd}
        onClick={() => onChoose(chat.id)}
      />
    )}
  </VirtualList>
)
