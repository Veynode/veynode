import { useQuery, useQueryClient } from "@tanstack/react-query"
import { AgentComposer, type Leaving } from "@veynode/chat"
import { promptOf } from "@veynode/chat/log"
import { useMode, usePage, useStackState } from "@veynode/navigation/react"
import {
  EMPTY_SESSIONS_SINCE,
  FOLDERS_SINCE,
  NAMED_SPACES_SINCE,
  type PromptContent,
  type Session,
  type Setup,
} from "@veynode/protocol"
import { useAtom, useSetAtom } from "jotai"
import { type ReactNode, useEffect, useRef, useState } from "react"

import { madeId, nodes, useNode, usePlaces } from "../../data/node"
import { useDraft } from "../../data/use-session"
import { type Place, placeKey } from "../../data/nodes"
import { keepSent } from "../../data/pictures"
import { goOnReading } from "../../data/reading"
import { AFTER_FIRST, NEW_CHAT, unsent, useStarting, useUnsent } from "../../data/unsent"
import { useAppNavigator, sessionPages } from "../../navigation"
import { AgentPicker, type Without } from "../../shell/AgentPicker"
import { Page } from "../../shell/Page"
import { aboutQuery, canTell } from "../agents/about-project"
import { ComputerPicker } from "../agents/ComputerPicker"
import { foldersIn } from "../agents/earlier"
import { FolderPicker } from "../agents/FolderPicker"
import { MoreFolders } from "../agents/MoreFolders"
import { NotConnected } from "../../shell/NotConnected"
import { tell } from "../../shell/tell"
import { hasMouse } from "../../shell/keys-free"
import { COMES, later } from "../../shell/later"
import { useTallTop } from "../../shell/use-tall-top"
import { installedAgentsQuery } from "../agents/queries"
import { PastChatsButton } from "../agents/PastChatsButton"
import { useEarlier } from "../agents/use-earlier"
import { likeIn, wantedIn, choosesFolderAtom, writesAtOnceAtom } from "../../shell/new-chat"
import { useSetUp } from "../agents/use-set-up"
import { useUsedFolders } from "../agents/use-used-folders"
import { startChat, takeOver } from "../agents/start-transition"
import { useOpenPicture } from "../bench/chat/PictureOverlay"
import { useOpenUnsent } from "../bench/chat/UnsentOverlays"
import { useConfigure } from "../bench/chat/use-configure"
import { useMentions } from "../bench/chat/use-mentions"
import { AgentsToGet, NoAgentYet } from "./AgentsToGet"
import { FirstStep } from "./FirstStep"
import { holdFoot } from "./hold-foot"
import { NewerNotice } from "./NewerNotice"
import { OutdatedNotice, SetUpNotice } from "./SetUpNotice"
import { SessionStart } from "./SessionStart"
import { SpaceName } from "./SpaceName"
import { useFirstComputer } from "./overview/use-first-computer"
import { type First, StartingChat } from "./StartingChat"
import { TerminalStart } from "./TerminalStart"
import { type ChosenFolder, folderOf, lastOf, useFolder } from "./use-folder"
import "./new-chat.css"

/** Only a wide screen has it: a phone has the same in its list. */
const Overview = later(
  async () => (await import("./overview/Overview")).Overview,
  <div {...COMES} className="min-h-0 flex-1" />,
)
/** A phone's list has it. This page is seldom opened there without a computer. */
const FirstComputer = later(
  async () => (await import("./overview/FirstComputer")).FirstComputer,
  <i hidden {...COMES} />,
)

/** With the same script. */
const Waiting = later(async () => (await import("./overview/Overview")).Waiting, null)

const RECENT = 5
const NO_MORE: string[] = []

type Kind = "chat" | Without

const firstOf = (prompt: PromptContent[]): First => ({ id: madeId(), at: Date.now(), prompt })

/**
 * Where a chat, a terminal or an empty space is started. It stays while the connection is away, with the words in it. On a
 * wide screen it is at the foot of the page that is there when no other is, under the computers, and under the chats that need the person.
 */
export function NewChatPage() {
  const { understood } = useNode()
  const places = usePlaces()
  // A computer without an agent still has a terminal. One that is too old is waited for, also while it updates.
  const isThere = understood && places.some(({ view }) => view.understood)
  const waitsFor =
    places.find(({ view }) => view.status === "connecting") ??
    // It was heard of, in another version. The others are only away.
    places.find(({ view }) => view.name !== "" && !view.understood) ??
    places[0]
  const first = useFirstComputer(places)
  const asked = useAsked()
  const phone = useMode() === "stack"
  return (
    // Files can be dropped anywhere on the page.
    <div data-chat={NEW_CHAT} className="relative flex h-full min-w-0 flex-1 flex-col bg-background">
      {!phone && (
        <Behind>
          <Overview {...first} />
        </Behind>
      )}
      {first.adds === "waits" ? (
        phone && (
          <Page>
            <FirstComputer {...first} />
          </Page>
        )
      ) : isThere ? (
        <Start key={asked} rises={first.adds === "leaves"} />
      ) : (
        phone && (
          <Page>
            <NotConnected place={waitsFor} main />
          </Page>
        )
      )}
    </div>
  )
}

/** Not to be reached while the chat that starts is over it. */
function Behind({ children }: { children: ReactNode }) {
  const starting = useStarting(NEW_CHAT)
  return (
    <div data-slot="new-behind" className="flex min-h-0 flex-1" inert={starting}>
      {children}
    </div>
  )
}

/** The last chat that the Marketplace, a folder or the Explorer led here for. Both can be beside this very page, which then begins anew. */
function useAsked(): string {
  const { active } = usePage()
  const { search } = useStackState()
  // While another page is over this one the address is that one's.
  const wanted = active ? wantedIn(search) : undefined
  const now = wanted ? `${wanted.agent} ${wanted.folder} ${wanted.on}` : active ? likeIn(search) : undefined
  const [asked, setAsked] = useState(now ?? "")
  if (now && now !== asked) setAsked(now)
  return asked
}

/**
 * On which computer, where there are several. The words that are written stay when it is another one. `rises`: the first
 * computer has just joined.
 */
function Start({ rises }: { rises: boolean }) {
  const places = usePlaces()
  const { search } = useStackState()
  // The store leads here, for a chat with an agent of it, and the Explorer, for one in a folder.
  const [wanted] = useState(() => wantedIn(search))
  // `/clear` in a chat leads here, for one like it, and so does a folder.
  const [like] = useState(() => {
    const id = likeIn(search)
    return nodes.view().sessions.find((session) => session.id === id)
  })
  // As last time, if that one is connected, until the person says otherwise.
  const [chosen, setChosen] = useState(() => {
    const itsPlace = like && places.find(({ node }) => node.has(like.id))
    if (itsPlace) return itsPlace.id
    const wantedPlace = places.find((one) => placeKey(one) === wanted?.on)
    if (wantedPlace) return wantedPlace.id
    const online = places.filter(({ view }) => view.status === "online")
    const [newest] = nodes.view().sessions
    return (online.find(({ node }) => newest && node.has(newest.id)) ?? online[0])?.id
  })
  // The same on another computer, once the person has said it.
  const [kind, setKind] = useState<Kind>()
  const phone = useMode() === "stack"
  // They came to write. On a screen that is touched the keyboard would cover what is there.
  const [comesToWrite] = useState(() => !phone && (wanted ?? like) !== undefined && hasMouse())
  const setWritesAtOnce = useSetAtom(writesAtOnceAtom)
  useEffect(() => {
    if (comesToWrite) setWritesAtOnce(true)
  }, [comesToWrite, setWritesAtOnce])
  const [begun, setBegun] = useState(false)
  const place = places.find(({ id }) => id === chosen) ?? places[0]!
  const likeHere = like && place.node.has(like.id) ? like : undefined
  const wantedHere = wanted && placeKey(place) === wanted.on ? wanted : undefined
  const folder = useFolder(place, () => wantedHere?.folder ?? folderOf(likeHere ?? lastOf(place.node.view().sessions)))
  return (
    <StartOn
      key={place.id ?? ""}
      place={place}
      like={likeHere}
      wanted={wantedHere}
      folder={folder}
      chosen={kind ?? ((wanted ?? like) && "chat")}
      onKind={setKind}
      onComputer={setChosen}
      // A phone has a page for it, which nobody opens for anything else.
      isBegun={phone || begun || (wanted ?? like) !== undefined}
      onBegin={() => setBegun(true)}
      rises={rises}
    >
      {places.length > 1 && <ComputerPicker places={places} value={place} onChange={setChosen} />}
    </StartOn>
  )
}

type StartOnProps = {
  place: Place
  /** The chat whose agent it begins with. Default: the last one. */
  like: Session | undefined
  /** The agent it begins with, before that. */
  wanted: { agent?: string | undefined } | undefined
  folder: ChosenFolder
  chosen: Kind | undefined
  onKind: (kind: Kind) => void
  onComputer: (id: string | undefined) => void
  /**
   * They are about to start something. Before that no agent is started and no computer asked: on a wide screen the page
   * is there whenever the app is opened.
   */
  isBegun: boolean
  onBegin: () => void
  rises: boolean
  children: ReactNode
}

/**
 * A chat, with which agent, how it is set, and the first words; or a terminal, and what runs in it; or an empty space.
 * On which computer and in which folder of it, for all: one sentence says it, and its words are what changes it.
 * `children`: the one for the computer, where there are several. The composer is at the end of the page, where it is in
 * the chat too.
 */
function StartOn(props: StartOnProps) {
  const { place, like, wanted, folder, chosen, onKind, onComputer, onBegin, rises, children } = props
  const { cwd, standIn, missing, outdated } = folder
  const { active } = usePage()
  const phone = useMode() === "stack"
  const top = useTallTop()
  const floats = phone && top.isTall
  const navigator = useAppNavigator()
  const { agents } = place.view
  const written = useUnsent(NEW_CHAT)
  const openPicture = useOpenPicture(NEW_CHAT)
  const openUnsent = useOpenUnsent(NEW_CHAT)
  const queries = useQueryClient()
  // As last time, until the person says otherwise. A chat started elsewhere meanwhile changes nothing here.
  const [last] = useState(() => like ?? lastOf(place.node.view().sessions))
  // The first agent was installed in one, to chat with it.
  const [hadNone] = useState(agents.length === 0)
  // What was written and not sent is to be seen again. It stays the chat when that is deleted.
  const [hasWritten, setHasWritten] = useState(false)
  if (!hasWritten && (written[0].text !== "" || written[0].attached.length > 0)) setHasWritten(true)
  const isBegun = props.isBegun || hasWritten
  const hasSession = place.view.protocol >= EMPTY_SESSIONS_SINCE
  const kind =
    // An older computer has none, and the one before may have been newer.
    (chosen === "session" && !hasSession ? undefined : chosen) ??
    // On a wide screen the composer is always there.
    (phone && last && last.agent === undefined && !last.onlyTabs && !hadNone && !hasWritten ? "terminal" : "chat")
  // The person may come back from a terminal where one was installed.
  useQuery({ ...installedAgentsQuery(place), enabled: active && isBegun })
  // Who has just signed in to an agent wants to chat with it.
  const [agentId, setAgentId] = useState(() => {
    const recent = place.node.view().sessions.find(({ agent, signsInTo, installs }) => agent ?? signsInTo ?? installs)
    return wanted?.agent ?? like?.agent ?? recent?.agent ?? recent?.signsInTo ?? recent?.installs?.agent
  })
  const [more, setMore] = useState(NO_MORE)
  /** Without one there are only terminals. */
  const offered = agents.find(({ id }) => id === agentId) ?? agents[0]
  const agent = kind === "chat" ? offered : undefined
  const {
    id: draft,
    state: told,
    refusal,
  } = useDraft(
    place,
    // What it can be set to is known without the project.
    !isBegun || (standIn && !missing) ? undefined : agent?.id,
    cwd,
    more,
  )
  const setUp = useSetUp(place, missing, { isAsked: active && isBegun })
  const { config, onConfigure } = useConfigure(
    `new ${placeKey(place)} ${agent?.id}`,
    told.config,
    async (id, value) => {
      if (agent) await place.node.configureDraft(agent.id, cwd, id, value, more)
    },
  )
  // Nothing is on its way while nobody has gone to the foot of the page.
  const state = { ...told, config, starting: isBegun && told.starting }
  // Not only when the person has written it all and sends it.
  useEffect(() => {
    if (refusal) tell(refusal)
  }, [refusal])
  // So that it can be named, and brought to another computer, while this one is away.
  const isOneOfSeveral = usePlaces().length > 1
  useQuery({
    ...aboutQuery(place, cwd ?? ""),
    enabled: active && isBegun && isOneOfSeveral && cwd !== undefined && canTell(place),
  })
  const page = useRef<HTMLDivElement>(null)
  const [writesAtOnce, setWritesAtOnce] = useAtom(writesAtOnceAtom)
  useEffect(() => {
    if (!writesAtOnce) return
    setWritesAtOnce(false)
    page.current?.querySelector("textarea")?.focus({ preventScroll: true })
  }, [writesAtOnce, setWritesAtOnce])
  const [choosesFolder, setChoosesFolder] = useAtom(choosesFolderAtom)
  const mentions = useMentions(place, draft)
  const used = useUsedFolders(place)
  // Who is new here has worked with the agent in a terminal, and is not to look for the folder.
  const earlier = useEarlier(place, isBegun && offered && used.length < RECENT ? [offered.id] : NO_MORE)
  const folders = new Set([...used, ...foldersIn(earlier.chats)])
  // Who comes back while it is still on its way sees it, too.
  const [first, setFirst] = useState(() => (written[0].starting ? firstOf(promptOf(written[0])) : undefined))
  /** How high the foot of a wide page was at the press of Send: it keeps that, or the lists would grow as they leave. */
  const [footHeight, setFootHeight] = useState<number>()
  /** The chat is there, and it is just about to be sent. */
  const [leaves, setLeaves] = useState<{ left: Leaving | undefined }>()
  /** What the chat says of its project until it is there. */
  const [drawn, setDrawn] = useState<Setup>()
  const [next, changeNext] = useUnsent(AFTER_FIRST)
  /** A new chat comes without the bench, open or not beside the one before. */
  const chatHref = (sessionId: string) => navigator.href(sessionPages.session, { sessionId })
  const start = async (agentId: string, prompt: PromptContent[]) => {
    const from = navigator.getState().stack.at(-1)?.key
    const cwd = setUp ? undefined : await folder.settled()
    const one = firstOf(prompt)
    keepSent(queries, NEW_CHAT, prompt)
    const isThere = startChat(
      NEW_CHAT,
      (left) => {
        setLeaves({ left })
        setFootHeight(page.current?.offsetHeight)
        setDrawn(setUp?.drawn())
        setFirst(one)
      },
      () => setLeaves(undefined),
    )
    try {
      const sessionId = setUp
        ? await setUp.start(agentId, { prompt, id: one.id })
        : await place.node.begin(agentId, cwd, prompt, more, one.id)
      keepSent(queries, sessionId, prompt)
      await isThere
      const next = unsent.of(AFTER_FIRST)
      // Before what was written in the chat itself, for who went there from the list meanwhile.
      if (next.text !== "" || next.attached.length > 0)
        unsent.change(sessionId, (now) => ({
          ...now,
          text: [next.text, now.text].filter(Boolean).join("\n"),
          attached: [...next.attached, ...now.attached],
        }))
      const drop = () => {
        unsent.drop(NEW_CHAT)
        unsent.drop(AFTER_FIRST)
      }
      goOnReading(NEW_CHAT, sessionId)
      // Who has gone elsewhere meanwhile stays there. It is in the list.
      if (navigator.getState().stack.at(-1)?.key !== from) return drop()
      // In place of this page: going back leads to the list.
      takeOver(sessionId, () => {
        navigator.navigate(chatHref(sessionId), { replace: true })
        drop()
      })
    } catch (error) {
      await isThere
      // Back in the composer, and behind it what was written since.
      const { text, attached } = unsent.of(AFTER_FIRST)
      unsent.change(NEW_CHAT, (now) => ({
        ...now,
        text: [now.text, text].filter(Boolean).join("\n"),
        attached: [...now.attached, ...attached],
      }))
      unsent.drop(AFTER_FIRST)
      takeOver(NEW_CHAT, () => setFirst(undefined))
      throw error
    }
  }
  /** Only gets the project there. What is written so far goes along, and is not sent. */
  const prepare = async (agentId: string) => {
    if (!setUp) return
    const from = navigator.getState().stack.at(-1)?.key
    const sessionId = await setUp.start(agentId)
    if (navigator.getState().stack.at(-1)?.key !== from) return
    const [now] = written
    if (now.text !== "" || now.attached.length > 0) unsent.change(sessionId, () => now)
    navigator.navigate(chatHref(sessionId), { replace: true })
    unsent.drop(NEW_CHAT)
  }
  const starting = first && offered && written[0].starting && (
    <div data-starts="" className="absolute inset-0 z-10 flex min-w-0 flex-col">
      <StartingChat
        place={place}
        agent={offered}
        cwd={cwd}
        first={leaves ? undefined : first}
        leaving={leaves?.left}
        setup={drawn}
        // Nothing can be sent before the first is there.
        unsent={[{ ...(leaves ? written[0] : next), starting: true }, changeNext]}
        state={state}
        mentions={mentions}
        onConfigure={onConfigure}
      />
    </div>
  )
  // Who comes back to one that is on its way sees nothing leave.
  if (starting && (phone || footHeight === undefined)) return starting
  const namesSpace = !agent && kind === "session" && place.view.protocol >= NAMED_SPACES_SINCE
  const pastChats = agent && <PastChatsButton place={place} agent={agent.id} isAsked={isBegun} />
  const moreFolders = agent &&
    cwd !== undefined &&
    place.view.protocol >= FOLDERS_SINCE &&
    (state.takesFolders || more.length > 0) && (
      <MoreFolders place={place} cwd={cwd} folders={more} recent={[...folders]} onChange={setMore} short={!phone} />
    )
  const sentence = (
    // What was sent goes where it says now.
    <h2 data-slot="new-sentence" inert={written[0].starting}>
      <span>
        <span>{agent ? "Ask " : "Open "}</span>
        <AgentPicker
          agents={agents}
          value={agent ?? (kind === "session" ? kind : "terminal")}
          hasSession={hasSession}
          onChange={(value) => {
            if (typeof value !== "string") setAgentId(value.agent)
            onKind(typeof value === "string" ? value : "chat")
          }}
        />
      </span>{" "}
      {children && (
        <>
          <span>
            <span>on </span>
            {children}
          </span>{" "}
        </>
      )}
      <span data-slot="new-folders">
        <span>{cwd === undefined && !standIn ? "with " : "in "}</span>
        <FolderPicker
          place={place}
          value={cwd}
          standIn={standIn}
          opens={choosesFolder}
          onOpened={() => setChoosesFolder(false)}
          recent={[...folders].slice(0, RECENT)}
          onChange={(path) => {
            folder.choose(path)
            setMore(
              path === undefined ? NO_MORE : (now) => (now.includes(path) ? now.filter((one) => one !== path) : now),
            )
          }}
        />
      </span>
    </h2>
  )
  const space = !agent && kind === "session" && (
    <>
      {namesSpace && <SpaceName />}
      <SessionStart place={place} folder={folder} />
    </>
  )
  // On a wide screen they leave with the rest.
  const notices = isBegun && !(phone && written[0].starting) && (
    <>
      {setUp && offered && <SetUpNotice place={place} setUp={setUp} onSetUp={() => prepare(offered.id)} />}
      {agent && outdated && <OutdatedNotice place={place} {...outdated} />}
      {agent && cwd !== undefined && !outdated && (
        <NewerNotice key={`${placeKey(place)} ${cwd}`} place={place} path={cwd} onWorkThere={onComputer} />
      )}
      {agent && <FirstStep place={place} agent={agent} />}
    </>
  )
  const composer = agent && (
    <AgentComposer
      agent={agent.name}
      state={state}
      unsent={written}
      first
      onSend={(prompt) => start(agent.id, prompt)}
      mentions={mentions}
      onRecall={async () => (draft ? place.node.request("session/prompts", { sessionId: draft }) : [])}
      // It is one already.
      onAfresh={(words) => written[1]((now) => ({ ...now, text: words }))}
      onConfigure={onConfigure}
      onPicture={openPicture}
      onOpen={openUnsent}
      settings={floats ? "inside" : "under"}
      // Beside the sentence there is no room for it, and under that it would be a line of its own.
      end={!phone && pastChats}
    />
  )
  const terminals = kind === "terminal" && <TerminalStart place={place} folder={folder} />
  if (!phone)
    return (
      <>
        {starting}
        <div
          ref={page}
          data-slot="chat-start"
          data-dock=""
          data-leaves={starting ? "" : undefined}
          data-rises={rises ? "" : undefined}
          inert={Boolean(starting)}
          style={starting ? { height: footHeight } : undefined}
          className="px-[max(1rem,calc(50%-24rem))] text-base"
        >
          <div data-slot="new-foot">
            <div data-slot="new-notices">{notices}</div>
            {/* To answer a chat is not to begin one. */}
            <Waiting />
            <div className="contents" onFocusCapture={onBegin} onPointerDownCapture={onBegin}>
              <div
                data-slot="new-line"
                className="mb-2 flex flex-wrap items-center gap-x-1 in-data-keyboard-tight:not-focus-within:not-has-data-popup-open:hidden"
              >
                {sentence}
                {moreFolders}
              </div>
              {space && <div className="flex flex-wrap items-center gap-3">{space}</div>}
              {/* The one of the chat is in its place. */}
              {!starting && composer}
              {!offered && kind === "chat" && <NoAgentYet />}
              {terminals && <div className="max-h-[40dvh] overflow-y-auto overscroll-contain">{terminals}</div>}
            </div>
          </div>
        </div>
      </>
    )
  return (
    <div ref={page} className="flex h-full min-w-0 flex-1 flex-col">
      <div
        ref={top.ref}
        aria-hidden
        className="pointer-events-none invisible absolute pt-[var(--stack-inset-top,0px)]"
      />
      <Page over>
        <div
          data-slot="chat-start"
          data-settings={floats && agent ? "inside" : undefined}
          className="flex w-full flex-1 flex-col px-[max(1rem,calc(50%-24rem))]"
        >
          <div
            data-in-middle=""
            className="flex flex-1 flex-col items-start justify-center gap-4 py-4 in-data-keyboard-tight:not-focus-within:hidden"
          >
            {sentence}
            {/* Right after the sentence: there is nothing to write, which the foot of the page is for. */}
            {space && <div className="mt-2 flex flex-col gap-3 self-stretch">{space}</div>}
            {/* They come later than the rest, which stays where it is. */}
            <div className="-mt-1 -ml-2 flex min-h-9 max-w-full flex-wrap items-center">
              {moreFolders}
              {pastChats}
            </div>
          </div>
          <div ref={holdFoot} data-slot="new-foot" className="mt-auto flex-none text-base">
            {notices}
            {composer}
            {!offered && <AgentsToGet place={place} />}
            {terminals}
          </div>
        </div>
      </Page>
    </div>
  )
}
