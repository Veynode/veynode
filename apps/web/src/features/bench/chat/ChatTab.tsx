import { AppsContext } from "@veynode/chat"
import type { ChatApp } from "@veynode/chat/log"
import { usePage } from "@veynode/navigation/react"
import type { BenchTab, Session } from "@veynode/protocol"
import { useCallback, useEffect } from "react"

import { usePlace } from "../../../data/node"
import { useSession } from "../../../data/use-session"
import { Empty } from "../../../shell/Page"
import { SessionApp } from "./SessionApp"
import { SessionRoom } from "./SessionRoom"

/** A chat in a tab: one more of the session, or a question on the side. */
export function ChatTab({ session, tab }: { session: Session; tab: Extract<BenchTab, { kind: "chat" }> }) {
  const chat = usePlace(session.id).view.sides.find(({ id }) => id === tab.sessionId)
  if (!chat) return <Empty title="This chat was removed" sticker="newChat" state="gone" />
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {chat.full ? <FullChat chat={chat} /> : <SideChat chat={chat} />}
    </div>
  )
}

function FullChat({ chat }: { chat: Session }) {
  const { id: sessionId, parentSessionId: beside } = chat
  const { active } = usePage()
  const { node } = usePlace(sessionId)
  const drawApp = useCallback(
    (app: ChatApp) => <SessionApp sessionId={sessionId} beside={beside} app={app} />,
    [sessionId, beside],
  )
  useEffect(() => {
    if (active) node.looked(sessionId)
  }, [active, node, sessionId])
  return (
    <AppsContext value={drawApp}>
      <SessionRoom session={chat} />
    </AppsContext>
  )
}

/** It knows the chat it is beside, and what is said here stays here. */
function SideChat({ chat }: { chat: Session }) {
  const { timeline, loaded } = useSession(chat.id)
  return (
    <>
      {loaded && timeline.items.length === 0 && (
        <p className="pointer-events-none absolute inset-0 m-auto h-fit max-w-64 text-center text-sm text-muted-foreground">
          Knows this chat and only reads. What is said here stays here.
        </p>
      )}
      <SessionRoom session={chat} />
    </>
  )
}
