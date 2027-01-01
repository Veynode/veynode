import { AppsContext } from "@veynode/chat"
import type { ChatApp } from "@veynode/chat/log"
import { useMode, usePage } from "@veynode/navigation/react"
import type { BenchTab, Session } from "@veynode/protocol"
import { useCallback, useEffect } from "react"

import { useOften, usePlace } from "../../../data/node"
import { useSession } from "../../../data/use-session"
import { Empty } from "../../../shell/Page"
import { useTallTop } from "../../../shell/use-tall-top"
import { SessionApp } from "./SessionApp"
import { SessionRoom } from "./SessionRoom"

/** A chat in a tab: one more of the session, or a question on the side. */
export function ChatTab({ session, tab }: { session: Session; tab: Extract<BenchTab, { kind: "chat" }> }) {
  const chat = useOften(usePlace(session.id), ({ sides }) => sides.find(({ id }) => id === tab.sessionId))
  const top = useTallTop()
  // As on the session's own page: there the composer floats over the talk, with the model in it.
  const floats = useMode() === "stack" && top.isTall
  if (!chat) return <Empty title="This chat was removed" sticker="newChat" state="gone" />
  return (
    <div className="relative flex min-h-0 flex-1 flex-col" data-settings={floats ? "title" : undefined}>
      {/* The title is the bench's. This only has the room that is kept clear above it, to be measured. */}
      <div
        ref={top.ref}
        aria-hidden
        className="pointer-events-none invisible absolute pt-[var(--stack-inset-top,0px)]"
      />
      {chat.full ? <FullChat chat={chat} floats={floats} /> : <SideChat chat={chat} floats={floats} />}
    </div>
  )
}

type ChatProps = { chat: Session; floats: boolean }

function FullChat({ chat, floats }: ChatProps) {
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
      <SessionRoom session={chat} modelInside={floats} />
    </AppsContext>
  )
}

/** It knows the chat it is beside, and what is said here stays here. */
function SideChat({ chat, floats }: ChatProps) {
  const { timeline, loaded } = useSession(chat.id)
  return (
    <>
      {loaded && timeline.items.length === 0 && (
        <p className="pointer-events-none absolute inset-0 m-auto h-fit max-w-64 text-center text-sm text-muted-foreground">
          Knows this chat and only reads. What is said here stays here.
        </p>
      )}
      <SessionRoom session={chat} modelInside={floats} />
    </>
  )
}
