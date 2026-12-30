import { AppCard, InlineApp } from "@veynode/chat"
import { type ChatApp } from "@veynode/chat/log"
import { usePageShown } from "@veynode/navigation/react"
import { useSetAtom } from "jotai"
import { type ComponentProps, use, useEffect, useRef } from "react"

import { useServerNews } from "../server-news"
import { useBenchTabs } from "../use-tabs"
import { AppInTalkContext, closeInTalkAtom } from "./app-in-talk"
import { useSight } from "./use-sight"

type SessionAppProps = {
  sessionId: string
  /** The session whose tabs are beside it, where that is another one. */
  beside?: string | undefined
  app: ChatApp
  /** Something lies over the conversation, and goes first. */
  onLeave?: (() => void) | undefined
}

/** An App in a session's conversation, which leads to its tab in the bench. The last one runs in its place. */
export function SessionApp({ sessionId, beside = sessionId, app, onLeave }: SessionAppProps) {
  const { panes, open } = useBenchTabs(beside)
  const inTalk = use(AppInTalkContext)
  const closeInTalk = useSetAtom(closeInTalkAtom)
  const onOpen = () => {
    onLeave?.()
    open({ kind: "app", appId: app.id, ...(beside !== sessionId && { chat: sessionId }) })
  }
  if (inTalk?.app.id === app.id)
    return <InTalk {...inTalk} sessionId={sessionId} onOpen={onOpen} onClose={() => closeInTalk(app.id)} />
  return (
    <AppCard
      app={app}
      shown={panes.some(({ front }) => front?.kind === "app" && front.appId === app.id)}
      onOpen={onOpen}
    />
  )
}

function InTalk({ sessionId, ...app }: { sessionId: string } & ComponentProps<typeof InlineApp>) {
  const box = useRef<HTMLDivElement>(null)
  useSight(box, app.app.id)
  // The agent may still write what it shows, and its tool work.
  useEffect(() => app.host.update(app.app), [app.host, app.app])
  return (
    <div ref={box}>
      <InlineApp {...app} problem={useServerNews(sessionId, app.app.server)?.short} covered={!usePageShown()} />
    </div>
  )
}
