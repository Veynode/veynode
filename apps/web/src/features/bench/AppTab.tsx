import { useMutation, useQueryClient } from "@tanstack/react-query"
import { AppAsk, AppSlot } from "@veynode/chat"
import { AppHost, type ChatApp, comingApp, type ToolItem } from "@veynode/chat/log"
import { type BenchTab, chatTabId, type OwnApp, type Session } from "@veynode/protocol"
import { usePageShown } from "@veynode/navigation/react"
import { Notice, Spinner } from "@veynode/ui"
import { memo, useEffect, useMemo } from "react"

import { Disconnected } from "../../data/link"
import { nodes, usePlace } from "../../data/node"
import { useOfSession } from "../../data/use-session"
import { nodeMutation } from "../../data/queries"
import { useAppNavigator } from "../../navigation"
import { Empty } from "../../shell/Page"
import { SwipeEdge } from "../../shell/SwipeEdge"
import { appAskIn } from "./app-ask"
import { callsOn, editsOf, filesChanged } from "./chat-edits"
import { wholeQuery } from "./queries"
import { useServerNews } from "./server-news"
import { useAll } from "./use-all"
import { useEditingCalls } from "./use-editing-calls"
import { useTalk } from "./use-talk"
import { useBenchTabs, useBringTab } from "./use-tabs"

/** An App from the conversation. This is the one place it runs in, for as long as its tab is there. */
export function AppTab({ session, tab }: { session: Session; tab: Extract<BenchTab, { kind: "app" }> }) {
  // Of another chat it is in the tabs of the session, and all that it asks goes to that chat.
  const chat = tab.chat ?? session.id
  const { all, ready, error } = useAll(chat, "apps")
  const { apps } = usePlace(session.id).node
  const call = all.items.find((item) => item.kind === "tool" && item.app?.id === tab.appId)
  // The agent may still write what it is to show.
  const coming = useOfSession(chat, ({ state }) => state.appsComing?.find(({ id }) => id === tab.appId))
  const early = useMemo(() => coming && comingApp(coming), [coming])
  const app = (call?.kind === "tool" ? call.app : undefined) ?? early
  // It may have come with its tab from another session, and is here before the node has said what it is.
  const host = app ? apps.host(AppHost, chat, app) : apps.running(chat, tab.appId)
  if (host)
    return (
      <Running
        key={tab.appId}
        session={session}
        chat={chat}
        appId={tab.appId}
        tabId={tab.id}
        server={tab.server}
        app={app}
        host={host}
      />
    )
  if (ready || error)
    return (
      <Empty
        title={error ? error.message : "This App is not in the chat any more"}
        sticker="plug"
        state={error ? "failed" : "gone"}
      />
    )
  return (
    <div className="grid flex-middle place-items-center">
      <Spinner />
    </div>
  )
}

/** What one of Veynode's own Apps runs in. Its chat is only a name for what the person has written in it. */
const ownHost = ({ id, cwd }: Session, app: OwnApp, title: string) =>
  nodes
    .of(id)
    .node.apps.host(AppHost, id, { id: app, title, server: "Veynode", input: { folder: cwd, chat: id } }, true)

/**
 * An App that comes with Veynode. It alone is told what the agent said it changed in the conversation: the files, and
 * the texts of one when it asks for them.
 */
export function OwnTab({
  session,
  tab,
  title,
}: {
  session: Session
  tab: Extract<BenchTab, { kind: "own" }>
  title: string
}) {
  const { all, ready } = useAll(session.id, "edits")
  const { cwd } = session
  const host = ownHost(session, tab.app, title)
  const queries = useQueryClient()
  const talk = useTalk()
  // A session that is a terminal has nobody to tell.
  const hasAgent = session.agent !== undefined
  useEffect(() => host.tell({ "veynode/takes-files": hasAgent }), [host, hasAgent])
  const calls = useEditingCalls(all)
  useEffect(() => {
    // They are on their way. One that runs already keeps those it knows from before.
    if (!ready) return host.tell({ "veynode/edits": null })
    host.tell({ "veynode/edits": filesChanged(calls, cwd) }, async (path) => {
      const read = async (call: ToolItem) =>
        call.more === undefined
          ? call
          : {
              ...call,
              ...(await queries.fetchQuery({
                ...wholeQuery(session.id, call),
                // The App keeps what it shows until this is here: it waits for the connection.
                networkMode: "online",
                retry: (_, error) => error instanceof Disconnected,
              })),
            }
      return editsOf(await Promise.all(callsOn(calls, cwd, path).map(read)), cwd, path)
    })
  }, [host, calls, cwd, ready, queries, session.id])
  return (
    <div className="relative min-h-0 flex-1">
      {talk.mark}
      <AppSlot host={host} covered={!usePageShown()} onMessage={talk.show} />
      <SwipeEdge />
    </div>
  )
}

/** The conversation grows with every word, and nothing here changes with that. */
const Running = memo(function Running({
  session,
  chat,
  appId,
  tabId,
  server,
  app,
  host,
}: {
  session: Session
  /** Whose it is. */
  chat: string
  appId: string
  tabId: string
  /** The key of its server. */
  server: string
  app: ChatApp | undefined
  host: AppHost
}) {
  const navigator = useAppNavigator()
  const talk = useTalk()
  const { close } = useBenchTabs(session.id)
  const bring = useBringTab(session.id)
  const place = usePlace(session.id)
  const news = useServerNews(session.id, server)
  const isCovered = !usePageShown()
  // The tool may still be working.
  useEffect(() => app && host.update(app), [host, app])
  const call = useOfSession(chat, (view) => appAskIn(view, appId))
  const requestId = call?.ask?.requestId
  const hasAgent = session.agent !== undefined
  const answer = useMutation(nodeMutation("session/answer", place.node))
  return (
    <>
      {news && (
        // The page is kept with the chat, and what it asks of its server fails.
        <Notice className="mx-3 my-2">
          <span className="min-w-0 flex-1">{news.all}</span>
        </Notice>
      )}
      <div className="relative min-h-0 flex-1">
        {talk.mark}
        <AppSlot
          host={host}
          covered={isCovered}
          // To the composer, where its words are now.
          onMessage={() => {
            if (chat !== session.id) bring()(chatTabId(chat))
            else if (hasAgent) talk.show()
            else navigator.to("/new")
          }}
          onClose={() => close([tabId])}
        />
        <SwipeEdge />
        {call && requestId !== undefined && (
          // Only there too: beside the App the conversation asks, and once is enough. Without an agent there is none.
          <div
            className={`absolute inset-x-3 bottom-[calc(12px+var(--stack-inset-bottom,0px))] mx-auto max-w-md ${hasAgent ? "@min-[720px]:hidden" : ""}`}
          >
            <AppAsk
              key={requestId}
              call={call}
              busy={answer.isPending}
              onAnswer={(given) => answer.mutate({ sessionId: chat, requestId, answer: given })}
            />
          </div>
        )}
      </div>
    </>
  )
})
