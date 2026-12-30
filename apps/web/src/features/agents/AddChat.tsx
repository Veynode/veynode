import type { Session } from "@veynode/protocol"
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Spinner } from "@veynode/ui"
import { MessageCirclePlusIcon } from "lucide-react"

import { AgentIcon } from "../../shell/AgentIcon"
import { useAddChat } from "../bench/use-add-chat"

/** Adds a chat to a session that has none yet: with which agent. */
export function AddChat({ session, small }: { session: Session; small: boolean }) {
  const chat = useAddChat(session)
  if (!chat) return null
  const icon = chat.adding === undefined ? <MessageCirclePlusIcon /> : <Spinner />
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size={small ? "icon" : "default"} aria-label={small ? "Add chat" : undefined} />
        }
      >
        {icon}
        {!small && "Add chat"}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {chat.agents.map(({ id, name }) => (
          <DropdownMenuItem key={id} onClick={() => chat.add(id)}>
            <AgentIcon agent={id} />
            <span className="truncate">{name}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
