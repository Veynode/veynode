import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
  AgentComposer,
  TaskDetailContext,
  EditingLine,
  ChatRoom,
  MentionIconContext,
  MentionTintContext,
  type OnSecret,
  putBack,
  SecretContext,
  type SystemAt,
  type Takeovers,
  SystemContext,
  TakeoversContext,
  wordsThatShine,
  openModels,
  PlanContext,
  SubagentContext,
  TerminalsContext,
} from "@veynode/chat"
import { atRest, withAppsComing, withComing } from "@veynode/chat/log"
import { useOfStack, usePage, usePageCovered } from "@veynode/navigation/react"
import {
  type BenchTab,
  chatTabId,
  isFullChat,
  type Mention,
  type PromptContent,
  REFUSALS_SINCE,
  type Session,
  tabOfTakeover,
  WATCHES_SINCE,
  PLAN_TABS_SINCE,
} from "@veynode/protocol"
import { toast } from "@veynode/ui"
import { useAtom } from "jotai"
import { type ComponentProps, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react"

import { Disconnected } from "../../../data/link"
import { isFromHere, useAnySession, usePlace, usePlaces } from "../../../data/node"
import { useOfSession, useSessionAtRest } from "../../../data/use-session"
import { isGone, type Place, placeKey, showsDesktop } from "../../../data/nodes"
import { allowComputerUse } from "../../../shell/computer-use"
import { handOver } from "../../../data/hand-over"
import { keepSent } from "../../../data/pictures"
import { nodeMutation } from "../../../data/queries"
import { readingPlace } from "../../../data/reading"
import { NEW_CHAT, unsent, useIsSending, useUnsent } from "../../../data/unsent"
import { isBench, sessionPages, useAppNavigator } from "../../../navigation"
import { AgentIcon } from "../../../shell/AgentIcon"
import { connected } from "../../../shell/connected"
import { ComputersNotAllowed } from "../../../shell/ComputerUseNotice"
import { ConnectionLine } from "../../../shell/ConnectionLine"
import { useSignInFromChat } from "../../../shell/server-sign-in"
import { startLike } from "../../../shell/new-chat"
import { NotConnected } from "../../../shell/NotConnected"
import { newsOf } from "../../../shell/reach"
import { tell } from "../../../shell/tell"
import { lastFrontOf } from "../front-tab"
import { useOpenFile } from "../use-open-file"
import { useBringTab, useShowFolder } from "../use-tabs"
import {
  shownItemAtom,
  useAgentTerminals,
  useOpenSubagent,
  useOpenTask,
  useTaskActions,
  useTaskChats,
} from "../use-tasks"
import { useUsing } from "./use-using"
import { useAtWorkBeside } from "./use-at-work"
import { useHost } from "./use-host"
import { AppLooks } from "./AppLooks"
import { AppInTalkContext, bringsAnotherApp, useAppInTalk } from "./app-in-talk"
import { ChatFoot } from "./ChatFoot"
import { useOpenSteps } from "./StepsOverlay"
import { useBenchTabs } from "../use-tabs"
import { FloatingWindow } from "./FloatingWindow"
import { FindInstead, FindRoom } from "./FindRoom"
import { backToComposer } from "./finding"
import { PagePicture, ScreenPicture } from "./PlacePicture"
import { Talk } from "./Talk"
import { MentionIcon, useMentionTint } from "./MentionIcon"
import { opensAtNews } from "./opens-at"
import { computerToast } from "../../../shell/ComputerIcon"
import { useOpenPicture } from "./PictureOverlay"
import { SideChatNotice } from "./SideChatNotice"
import { useOpenUnsent } from "./UnsentOverlays"
import { useAskFirst, useSettings } from "./use-configure"
import { useContextReport } from "./use-context"
import { useEditing, useWritingIn } from "./use-editing"
import { useMentions } from "./use-mentions"
import { useRowParts } from "./use-row-parts"
import { useShownBeside } from "./use-shown-beside"
import { useWithoutRepeats } from "./use-without-repeats"

type SessionRoomProps = {
  session: Session
  /** The composer has the model and the context in it, and no line under it. */
  modelInside?: boolean
  /** Which agent it has, where it can have another. */
  other?: ComponentProps<typeof AgentComposer>["other"]
}

/** The talk of a session, and where the person writes. */
export function SessionRoom({ session, modelInside = false, other }: SessionRoomProps) {
  const { id: sessionId } = session
  const place = usePlace(sessionId)
  const { node: there } = place
  const { status, agents, removedAgents } = place.view
  const readable = useOfSession(sessionId, (view) => view.readable)
  const loaded = useOfSession(sessionId, (view) => view.loaded)
  const gone = isGone(place)
  const showsTalk = (readable && (loaded || status !== "outdated")) || status === "online"
  const works = session.status !== "idle" && !gone
  // That it worked is in the session itself, which the node sends.
  const stop = useMutation(nodeMutation("session/cancel", there))
  const sendNow = () => stop.mutate({ sessionId })
  const { state, onConfigure } = useSettings(sessionId)
  const note = useMutation(nodeMutation("app/note", there))
  const context = useContextReport(session)
  const onNearEndChange = useCallback((near: boolean) => there.seesEnd(sessionId, near), [there, sessionId])
  const parts = useRowParts(session)
  const navigator = useAppNavigator()
  // Not a mutation: react-query keeps what those are given.
  const composer = useRef<HTMLDivElement>(null)
  const { editing, sent, ...edit } = useEditing(session, composer)
  /** Where what is in the composer is kept. */
  const writingIn = useWritingIn(sessionId)
  const sends = useIsSending(writingIn) && status !== "online"
  const openUnsentPicture = useOpenPicture(writingIn)
  const openUnsent = useOpenUnsent(writingIn)
  const goToChat = useCallback((id: string) => navigator.to(sessionPages.session, { sessionId: id }), [navigator])
  const askFirst = useAskFirst(session, state.config, onConfigure)
  const hasModels = state.config.some(({ category }) => category === "model")
  const isSide = !isFullChat(session)
  const isInTab = session.parentSessionId !== undefined
  const changeModel = useCallback(() => {
    backToComposer(sessionId)
    openModels(composer.current)
  }, [sessionId])
  const onSecret = useCallback<OnSecret>(
    (requestId, secret) =>
      there.request("session/secret", { sessionId, requestId, secret }).then(
        () => true,
        (error: Error) => {
          tell(error)
          return false
        },
      ),
    [there, sessionId],
  )
  const queries = useQueryClient()
  const { onStop: onStopTask, onSee: onSeeTasks, onGoal } = useTaskActions(sessionId)
  const chats = useTaskChats(sessionId)
  const openTask = useOpenTask(sessionId)
  const [shows, show] = useAtom(shownItemAtom)
  // A chat in a tab is beside the one of its session, and so is what it leads to.
  const beside = session.parentSessionId ?? sessionId
  const drawMention = useCallback(
    (mention: Mention, size: number) => <MentionIcon mention={mention} beside={beside} size={size} />,
    [beside],
  )
  const tintMention = useMentionTint()
  const takeBack = async (ids: string[]) => {
    const taken = await Promise.allSettled(ids.map((promptId) => there.unqueue(sessionId, promptId)))
    // The agent has read the others meanwhile.
    const prompts = taken.flatMap((one) => (one.status === "fulfilled" && one.value ? [one.value] : []))
    if (prompts.length === 0) return
    backToComposer(sessionId)
    unsent.change(sessionId, (now) => putBack(now, prompts))
  }
  const takeQueue = () => void takeBack(state.queue.map(({ id }) => id))
  const using = useUsing(sessionId)
  // It may not be installed any more.
  const { agent: agentId = "" } = session
  const agent = [...agents, ...removedAgents].find(({ id }) => id === agentId) ?? { id: agentId, name: agentId }
  const bringTab = useBringTab(beside)
  const askAside = async (prompt: PromptContent[]) => {
    const bring = bringTab()
    bring(await there.request("bench/open", { sessionId: beside, kind: "chat", ...(prompt.length > 0 && { prompt }) }))
  }
  /** A new chat with the same agent in the same folder. From one in a tab that is in a tab too. */
  const startAfresh = (words: string) => {
    if (isSide) return void askAside(words ? [{ type: "text", text: words }] : []).catch(tell)
    if (isInTab) return void addChat(words).catch(tell)
    if (words) unsent.add(NEW_CHAT, words)
    startLike(navigator, sessionId)
  }
  const addChat = async (words: string) => {
    const bring = bringTab()
    const tabId = await there.request("bench/open", { sessionId: beside, kind: "chat", agent: agentId })
    const tab = there.session(beside).state.bench.tabs.find(({ id }) => id === tabId)
    if (words && tab?.kind === "chat") unsent.add(tab.sessionId, words)
    bring(tabId)
  }
  /** What was selected waits in a new side chat for what the person asks about it. */
  const quoteAside = async (text: string) => {
    if (!connected(there)) return
    const bring = bringTab()
    try {
      const tabId = await there.request("bench/open", { sessionId, kind: "chat" })
      // The node tells what the tabs are now before it answers.
      const tab = there.session(sessionId).state.bench.tabs.find(({ id }) => id === tabId)
      if (tab?.kind === "chat") unsent.addSelection(tab.sessionId, { from: "chat", text })
      bring(tabId)
    } catch (error) {
      tell(error as Error)
    }
  }
  const runShell = async (command: string) => {
    try {
      await there.request("session/shell", { sessionId, command })
    } catch (error) {
      if (!(error instanceof Disconnected) || status !== "online") throw error
      // Nobody knows whether it arrived. Back in the composer by itself it would be run twice; gone, it is to be typed again.
      toast.offer("The connection was lost", "Put back", () => unsent.add(sessionId, `!${command}`), {
        ...computerToast(place),
        detail: `This may still run, and its output then comes to the chat: ${command}`,
      })
    }
  }
  const showFolder = useShowFolder(beside)
  const openFile = useOpenFile(session, session.parentSessionId)
  const openSteps = useOpenSteps(sessionId)
  const systemAt = useSystemAt(place)
  const tabsBeside = useOfSession(beside, (view) => view.state.bench.tabs)
  const takeovers = useTakeovers(session, place, tabsBeside)
  useTakeFromAddress(session, loaded && status === "online", takeovers.onTake)
  // A side chat only reads, so there is no mode to choose.
  const shown = useMemo(
    () => (isSide ? { ...state, config: state.config.filter(({ category }) => category !== "mode") } : state),
    [isSide, state],
  )
  return (
    <AppLooks sessionId={sessionId}>
      <HandedOver session={session} />
      <TaskDetailContext value={openTask}>
        <MentionIconContext value={drawMention}>
          <MentionTintContext value={tintMention}>
            <FindRoom key={sessionId} session={session}>
              <ChatRoom
                chat={sessionId}
                composer={
                  <ChatFoot
                    ref={composer}
                    notices={
                      <>
                        <ComputersNotAllowed sessionId={sessionId} className="mx-auto mb-2 w-full max-w-3xl" />
                        {!isInTab && <SideChatNotice sessionId={sessionId} className="mx-auto mb-2 w-full max-w-3xl" />}
                        <FindInstead session={session} />
                      </>
                    }
                    shelf={{
                      tasks: loaded && !gone ? [...chats, ...(state.tasks ?? [])] : undefined,
                      endedTasks: loaded ? state.endedTasks : undefined,
                      works,
                      agentIcon: <AgentIcon agent={agentId} />,
                      onStop: onStopTask,
                      onSee: onSeeTasks,
                      onWorkflow: (id) => show({ sessionId, id }),
                      goal: loaded && !gone ? state.goal : undefined,
                      onGoal,
                      wakes: loaded && !gone ? state.wakes : undefined,
                      using,
                      instead:
                        editing !== undefined && newsOf(place) === undefined
                          ? { isShown: true, line: <EditingLine onCancel={edit.onCancel} /> }
                          : {
                              isShown: newsOf(place) !== undefined || (sends && status === "connecting"),
                              line: <ConnectionLine place={place} sends={sends} />,
                            },
                    }}
                  >
                    <Writing
                      chat={sessionId}
                      unsentIn={writingIn}
                      agent={agent.name}
                      state={shown}
                      running={works}
                      onSend={(prompt) => {
                        keepSent(queries, sessionId, prompt)
                        return editing === undefined
                          ? there.prompt(sessionId, prompt, lastFrontOf(sessionId))
                          : edit.onSend(editing, prompt)
                      }}
                      onAside={isInTab || editing !== undefined ? undefined : askAside}
                      onAfresh={editing === undefined ? startAfresh : undefined}
                      onShell={editing === undefined ? runShell : undefined}
                      onRecall={() => there.request("session/prompts", { sessionId })}
                      place={place}
                      beside={beside}
                      isSide={isSide}
                      onStop={() => stop.mutate({ sessionId, stay: true })}
                      onSendNow={sendNow}
                      onLeave={editing === undefined ? undefined : edit.onCancel}
                      // A side chat is for a question of now: nothing tells that one was answered hours later.
                      onLater={
                        isSide || editing !== undefined
                          ? undefined
                          : state.later && (() => navigator.openOverlay("send-later", { param: sessionId }))
                      }
                      onTakeBack={takeQueue}
                      onConfigure={onConfigure}
                      onForget={(appId) => note.mutate({ sessionId, appId, text: null })}
                      // What is chosen there goes to the chat the tab belongs to.
                      onFolder={isSide ? undefined : () => showFolder(session.cwd)}
                      settings={modelInside ? "inside" : "under"}
                      other={other}
                      context={context}
                      onPicture={openUnsentPicture}
                      onOpen={openUnsent}
                      drawPoster={parts.drawPoster}
                    />
                  </ChatFoot>
                }
              >
                {showsTalk ? (
                  <SecretContext value={onSecret}>
                    <SystemContext value={systemAt}>
                      <TakeoversContext value={takeovers}>
                        <SessionTalk
                          {...parts}
                          sent={sent}
                          onChat={goToChat}
                          editing={editing}
                          askFirst={status === "online" ? askFirst : undefined}
                          onChangeModel={hasModels && status === "online" ? changeModel : undefined}
                          sessionId={sessionId}
                          waiting={{
                            queue: state.queue,
                            later: state.later,
                            goesOnAt: state.goesOnAt,
                            onTakeBack: takeQueue,
                            // Another program works in it, which cannot be stopped from here.
                            onSendNow: state.worksElsewhere ? undefined : sendNow,
                            onTakeLater: (id) => void takeBack([id]),
                            move: session.move,
                            setup: loaded && state.setup ? { of: state.setup, agent: agent.name } : undefined,
                            onStay: () =>
                              void there.request("session/stay", { sessionId }).catch((error: Error) => tell(error)),
                          }}
                          commands={state.commands}
                          shining={wordsThatShine(state.config)}
                          tasks={state.tasks}
                          onStopTask={onStopTask}
                          shows={shows?.sessionId === sessionId ? shows : undefined}
                          onSteps={openSteps}
                          onFile={openFile}
                          quoting={{
                            onAdd: (text) => {
                              backToComposer(sessionId)
                              unsent.addSelection(writingIn, { from: "chat", text })
                            },
                            onAside: isInTab ? undefined : (text) => void quoteAside(text),
                          }}
                          {...readingPlace(sessionId, () => there.readEnd(sessionId))}
                          onNearEndChange={onNearEndChange}
                        />
                      </TakeoversContext>
                    </SystemContext>
                  </SecretContext>
                ) : (
                  <NotConnected place={place} />
                )}
              </ChatRoom>
            </FindRoom>
          </MentionTintContext>
        </MentionIconContext>
      </TaskDetailContext>
    </AppLooks>
  )
}

/**
 * What was not sent in the chat this one was continued from, at another computer, comes here. Also for one that went by
 * itself once its agent was done: no page was there to hand it over. Alone, or the whole room would be drawn again as its
 * page leaves the front, in the midst of the move.
 */
function HandedOver({ session: { id, cwd, archivedAt } }: { session: Session }) {
  const from = useOfSession(id, ({ timeline }) => {
    // Only until the person goes on here, or the chat goes on from here: a later draft stays where it is written.
    const item = timeline.items.findLast(
      (item) => item.kind === "prompt" || (item.kind === "notice" && item.chat !== undefined),
    )
    return item?.kind === "notice" && item.title === "Continued from" ? item.chat?.id : undefined
  })
  const before = useAnySession(from ?? "")
  const [written] = useUnsent(from ?? "")
  // Not while another page is in front: in the old chat, the words would leave the composer as they are typed.
  const { active } = usePage()
  // Only once it is put away there: one that goes on keeps its own.
  const was = active && archivedAt === undefined && before?.archivedAt !== undefined ? before.cwd : undefined
  useEffect(() => {
    if (from !== undefined && was !== undefined) handOver(from, id, [was, cwd])
  }, [from, was, cwd, id, written])
  return null
}

type WritingProps = Omit<ComponentProps<typeof AgentComposer>, "unsent" | "mentions"> & {
  chat: string
  /** Where what is written is kept. */
  unsentIn: string
  place: Place
  /** The chat with the tabs: another one for a side chat. */
  beside: string
  isSide: boolean
}

/** Alone, as it is drawn again with every key. */
function Writing({ chat, unsentIn, place, beside, isSide, ...composer }: WritingProps) {
  const tabs = useOfSession(beside, (view) => view.state.bench.tabs)
  const mentions = useMentions(place, chat, { tabs, beside }, isSide)
  return (
    <AgentComposer
      {...composer}
      unsent={useUnsent(unsentIn)}
      mentions={mentions}
      placeholder={isSide ? "Ask on the side" : undefined}
    />
  )
}

/** Alone, as it is drawn again with every word that comes. */
function SessionTalk({
  sessionId,
  tasks,
  ...talk
}: { sessionId: string } & Omit<
  ComponentProps<typeof Talk>,
  "timeline" | "readable" | "history" | "onEarlier" | "onLater" | "onToEnd" | "onReadAt" | "earlierComes" | "inline"
>) {
  // The page over it goes first, in a draw of its own, and then comes all that was missed.
  const isCovered = useDeferredValue(usePageCovered())
  const {
    timeline: written,
    coming,
    state,
    loaded,
    current,
    readable,
    history,
  } = useSessionAtRest(sessionId, isCovered, bringsAnotherApp)
  const { appsComing } = state
  const timeline = useMemo(() => withAppsComing(written, appsComing), [written, appsComing])
  const place = usePlace(sessionId)
  const { node, view } = place
  const gone = isGone(place)
  const session = useAnySession(sessionId)
  // Looking at it takes the mark, so it is kept from the start. The list may learn of it only as the log is read.
  const unseen = session?.unseen === true && session.status === "idle"
  const [wasUnseen, setWasUnseen] = useState(unseen)
  if (unseen && !wasUnseen && !current) setWasUnseen(true)
  // Where it opens is settled as the talk is drawn: not from what was here before the answer. Once drawn it stays.
  const awaits = wasUnseen && !current && !gone && view.status !== "outdated"
  const [isDrawn, setDrawn] = useState(false)
  if (!isDrawn && readable && !awaits) setDrawn(true)
  // Its computer is away: what is here may be days old.
  const isOld = readable && (!loaded || gone)
  const all = useMemo(() => {
    const all = withComing(timeline, coming)
    return isOld ? atRest(all) : all
  }, [timeline, coming, isOld])
  const shown = useWithoutRepeats(sessionId, all)
  const inTalk = useAppInTalk(sessionId, loaded ? timeline : undefined)
  useShownBeside(sessionId, loaded ? timeline : undefined, talk.onShown)
  useAtWorkBeside(sessionId)
  useHost(sessionId, session?.parentSessionId !== undefined)
  const height = inTalk?.height
  const { open, front: beside } = useBenchTabs(sessionId)
  const plan = { open: () => open({ kind: "plan" }), isShown: beside?.kind === "plan" }
  const openSubagent = useOpenSubagent(sessionId)
  const terminals = useAgentTerminals(sessionId)
  return (
    <AppInTalkContext value={inTalk}>
      <TerminalsContext value={terminals}>
        <SubagentContext value={openSubagent}>
          <PlanContext value={view.protocol >= PLAN_TABS_SINCE ? plan : undefined}>
            <Talk
              {...talk}
              isFromHere={isFromHere}
              defaultPosition={opensAtNews(sessionId, timeline, wasUnseen && current)}
              readable={readable && (isDrawn || !awaits)}
              timeline={shown}
              tasks={loaded && !gone ? tasks : undefined}
              history={loaded ? history : Number.POSITIVE_INFINITY}
              onEarlier={(around, isClose) => void node.readEarlier(sessionId, around, isClose)}
              onLater={(around) => void node.readLater(sessionId, around)}
              onToEnd={() => node.toEnd(sessionId)}
              onReadAt={(seq) => node.readAt(sessionId, seq)}
              earlierComes={view.status === "online"}
              inline={inTalk && height !== undefined ? { id: inTalk.app.id, height } : undefined}
            />
          </PlanContext>
        </SubagentContext>
      </TerminalsContext>
      <FloatingWindow sessionId={sessionId} timeline={loaded ? timeline : undefined} />
    </AppInTalkContext>
  )
}

/**
 * A notification leads to what is to be done by hand, not only to the chat: its address names the request (`take`). It
 * goes there once, and the way back is to the chat. One that is settled by then leaves the person in the chat.
 */
function useTakeFromAddress(
  { id: sessionId, parentSessionId, takeover }: Session,
  isKnown: boolean,
  onTake: Takeovers["onTake"],
) {
  const navigator = useAppNavigator()
  const take = useOfStack(({ stack, search }) => {
    const top = stack.at(-1)
    // In a tab it is on the page of its session.
    const isHere =
      parentSessionId === undefined
        ? top?.name === sessionPages.session && top.params.sessionId === sessionId
        : top !== undefined && isBench(top) && top.params.sessionId === parentSessionId
    return isHere ? new URLSearchParams(search).get("take") : null
  })
  const request = isKnown && takeover?.requestId === take ? takeover : undefined
  useEffect(() => {
    if (!request) return
    if (parentSessionId === undefined) navigator.to(sessionPages.session, { sessionId }, { replace: true })
    else
      navigator.to(
        sessionPages.bench,
        { sessionId: parentSessionId },
        { search: { tab: chatTabId(sessionId) }, replace: true },
      )
    const { requestId: id, ...asked } = request
    onTake({ id, takeover: asked })
  }, [request, navigator, sessionId, parentSessionId, onTake])
}

/** Where the person allows what the system of a computer asks for. */
function useSystemAt(own: Place): SystemAt {
  const places = usePlaces()
  const { mutate } = useMutation(allowComputerUse)
  return useCallback(
    (at) => {
      const place = at === undefined ? own : places.find(({ name }) => name === at)
      if (!place) return { away: at }
      const open = place.view.status === "online" ? () => mutate(place) : undefined
      return { away: place.isHere ? undefined : place.name, open }
    },
    [own, places, mutate],
  )
}

/** Where the person does by hand what the agent asks of them, and which of it they are at. */
function useTakeovers(
  { id: sessionId, parentSessionId, takeover }: Session,
  place: Place,
  tabs: BenchTab[],
): Takeovers {
  const navigator = useAppNavigator()
  const { isHere, name } = place
  const refuses = place.view.protocol >= REFUSALS_SINCE
  const computerId = placeKey(place)
  // The page it is on. For one in a tab that is its session's.
  const { sessionId: page = sessionId } = usePage().entry.params
  const bringTab = useBringTab(parentSessionId ?? sessionId)
  const { mutate: run } = useMutation(nodeMutation("session/run", place.node))
  const signIn = useSignInFromChat(sessionId)
  const [taken, setTaken] = useState<string>()
  const tabId = takeover && tabOfTakeover(takeover)
  // They can also close it. Then the card has its other answer again.
  const isGone = tabId !== undefined && !tabs.some(({ id }) => id === tabId)
  return useMemo(
    () => ({
      drawPlace: ({ terminal, web, server }) => {
        if (terminal || server !== undefined) return undefined
        if (!web) return showsDesktop(place) ? <ScreenPicture place={place} /> : undefined
        if (place.view.protocol < WATCHES_SINCE) return undefined
        const tab = tabs.find(({ id }) => id === web.tabId)
        return <PagePicture sessionId={parentSessionId ?? sessionId} tab={tab} place={place} />
      },
      computer: name,
      isHere,
      refuses,
      taken: isGone ? undefined : taken,
      running: isGone || !takeover?.runs ? undefined : takeover.requestId,
      onRun: ({ id: requestId, takeover: { terminal } }) =>
        run(
          { sessionId, requestId },
          {
            // Not before: the page that shows the terminal types it in. Where it was typed in already they press Return.
            onSettled: () => {
              if (!terminal || isGone) return
              setTaken(requestId)
              bringTab()(terminal.tabId)
            },
          },
        ),
      onTake: ({ id, takeover }) => {
        const { terminal, web, server } = takeover
        // It can be begun again, so the card stays as it is until the node says how it went.
        if (server !== undefined) return signIn(server)
        if (terminal && isGone)
          return toast.error("This terminal was closed", { sticker: "terminal", detail: terminal.title })
        if (web && isGone) return toast.error("This page was closed", { detail: web.site })
        setTaken(id)
        const tabId = tabOfTakeover(takeover)
        if (tabId !== undefined) bringTab()(tabId)
        else if (!isHere) navigator.to(sessionPages.computer, { sessionId: page, computerId }, { search: { take: id } })
      },
    }),
    [
      navigator,
      page,
      bringTab,
      name,
      place,
      tabs,
      isHere,
      refuses,
      computerId,
      isGone,
      taken,
      run,
      signIn,
      sessionId,
      parentSessionId,
      takeover,
    ],
  )
}
