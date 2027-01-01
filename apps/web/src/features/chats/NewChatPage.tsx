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
import { useAtom } from "jotai"
import { type ReactNode, useEffect, useRef, useState } from "react"

import { madeId, useNode, useNodes } from "../../data/node"
import { useDraft } from "../../data/use-session"
import { type Place, placeKey } from "../../data/nodes"
import { keepSent } from "../../data/pictures"
import { AFTER_FIRST, NEW_CHAT, unsent, useUnsent } from "../../data/unsent"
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
import { useTallTop } from "../../shell/use-tall-top"
import { installedAgentsQuery } from "../agents/queries"
import { PastChatsButton } from "../agents/PastChatsButton"
import { useEarlier } from "../agents/use-earlier"
import { likeIn, wantedIn, writesAtOnceAtom } from "../../shell/new-chat"
import { useSetUp } from "../agents/use-set-up"
import { startChat, takeOver } from "../agents/start-transition"
import { useOpenPicture } from "../bench/chat/PictureOverlay"
import { useOpenUnsent } from "../bench/chat/UnsentOverlays"
import { useConfigure } from "../bench/chat/use-configure"
import { useMentions } from "../bench/chat/use-mentions"
import { AgentsToGet } from "./AgentsToGet"
import { FirstStep } from "./FirstStep"
import { holdFoot } from "./hold-foot"
import { NewerNotice } from "./NewerNotice"
import { OutdatedNotice, SetUpNotice } from "./SetUpNotice"
import { SessionStart } from "./SessionStart"
import { SpaceName } from "./SpaceName"
import { type First, StartingChat } from "./StartingChat"
import { TerminalStart } from "./TerminalStart"
import { type ChosenFolder, folderOf, lastOf, useFolder } from "./use-folder"
import "./new-chat.css"

const RECENT = 5
const NO_MORE: string[] = []

type Kind = "chat" | Without

const firstOf = (prompt: PromptContent[]): First => ({ id: madeId(), at: Date.now(), prompt })

/** Where a chat, a terminal or an empty space is started. It stays while the connection is away, with the words in it. */
export function NewChatPage() {
  const { understood } = useNode()
  const { places } = useNodes()
  // A computer without an agent still has a terminal. One that is too old is waited for, also while it updates.
  const isThere = understood && places.some(({ view }) => view.understood)
  const waitsFor =
    places.find(({ view }) => view.status === "connecting") ??
    // It was heard of, in another version. The others are only away.
    places.find(({ view }) => view.name !== "" && !view.understood) ??
    places[0]
  const asked = useAsked()
  const phone = useMode() === "stack"
  if (isThere) return <Start key={asked} />
  return (
    <Page untitled={!phone}>
      <NotConnected place={waitsFor} main />
    </Page>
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

/** On which computer, where there are several. The words that are written stay when it is another one. */
function Start() {
  const { places, sessions } = useNodes()
  const { search } = useStackState()
  // The store leads here, for a chat with an agent of it, and the Explorer, for one in a folder.
  const [wanted] = useState(() => wantedIn(search))
  // `/clear` in a chat leads here, for one like it, and so does a folder.
  const [like] = useState(() => {
    const id = likeIn(search)
    return sessions.find((session) => session.id === id)
  })
  // As last time, if that one is connected, until the person says otherwise.
  const [chosen, setChosen] = useState(() => {
    const itsPlace = like && places.find(({ node }) => node.has(like.id))
    if (itsPlace) return itsPlace.id
    const wantedPlace = places.find((one) => placeKey(one) === wanted?.on)
    if (wantedPlace) return wantedPlace.id
    const online = places.filter(({ view }) => view.status === "online")
    return (online.find(({ node }) => sessions[0] && node.has(sessions[0].id)) ?? online[0])?.id
  })
  // The same on another computer, once the person has said it.
  const [kind, setKind] = useState<Kind>()
  const [lands, setLands] = useState(false)
  const phone = useMode() === "stack"
  const place = places.find(({ id }) => id === chosen) ?? places[0]!
  const likeHere = like && place.node.has(like.id) ? like : undefined
  const wantedHere = wanted && placeKey(place) === wanted.on ? wanted : undefined
  const folder = useFolder(place, () => wantedHere?.folder ?? folderOf(likeHere ?? lastOf(place.view.sessions)))
  return (
    <StartOn
      key={place.id ?? ""}
      place={place}
      like={likeHere}
      wanted={wantedHere}
      folder={folder}
      chosen={kind ?? ((wanted ?? like) && "chat")}
      onKind={setKind}
      onComputer={(id) => {
        setLands(true)
        setChosen(id)
      }}
    >
      {places.length > 1 && (
        <ComputerPicker
          places={places}
          value={place}
          onChange={(id) => {
            setLands(true)
            setChosen(id)
          }}
          large={!phone && (lands ? "lands" : true)}
        />
      )}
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
  children: ReactNode
}

/**
 * A chat, with which agent, how it is set, and the first words; or a terminal, and what runs in it; or an empty space.
 * On which computer and in which folder of it, for all: one sentence says it, and its words are what changes it; on a wide screen these
 * are things as on a desk. `children`: the one for the computer, where there are several. The composer is at the end of
 * the page, where it is in the chat too.
 */
function StartOn({ place, like, wanted, folder, chosen, onKind, onComputer, children }: StartOnProps) {
  const { cwd, standIn, missing, outdated } = folder
  const { active } = usePage()
  const phone = useMode() === "stack"
  const top = useTallTop()
  const floats = phone && top.isTall
  const navigator = useAppNavigator()
  const { agents, sessions } = place.view
  const written = useUnsent(NEW_CHAT)
  const openPicture = useOpenPicture(NEW_CHAT)
  const openUnsent = useOpenUnsent(NEW_CHAT)
  const queries = useQueryClient()
  // As last time, until the person says otherwise. A chat started elsewhere meanwhile changes nothing here.
  const [last] = useState(like ?? lastOf(sessions))
  // The first agent was installed in one, to chat with it.
  const [hadNone] = useState(agents.length === 0)
  // What was written and not sent is to be seen again. It stays the chat when that is deleted.
  const [hasWritten, setHasWritten] = useState(false)
  if (!hasWritten && (written[0].text !== "" || written[0].attached.length > 0)) setHasWritten(true)
  const hasSession = place.view.protocol >= EMPTY_SESSIONS_SINCE
  const kind =
    // An older computer has none, and the one before may have been newer.
    (chosen === "session" && !hasSession ? undefined : chosen) ??
    (last && last.agent === undefined && !last.onlyTabs && !hadNone && !hasWritten ? "terminal" : "chat")
  // The person may come back from a terminal where one was installed.
  useQuery({ ...installedAgentsQuery(place), enabled: active })
  // Who has just signed in to an agent wants to chat with it.
  const [agentId, setAgentId] = useState(() => {
    const recent = sessions.find(({ agent, signsInTo, installs }) => agent ?? signsInTo ?? installs)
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
    standIn && !missing ? undefined : agent?.id,
    cwd,
    more,
  )
  const setUp = useSetUp(place, missing, { isAsked: active })
  const { config, onConfigure } = useConfigure(
    `new ${placeKey(place)} ${agent?.id}`,
    told.config,
    async (id, value) => {
      if (agent) await place.node.configureDraft(agent.id, cwd, id, value, more)
    },
  )
  const state = { ...told, config }
  // Not only when the person has written it all and sends it.
  useEffect(() => {
    if (refusal) tell(refusal)
  }, [refusal])
  // So that it can be named, and brought to another computer, while this one is away.
  const isOneOfSeveral = useNodes().places.length > 1
  useQuery({
    ...aboutQuery(place, cwd ?? ""),
    enabled: active && isOneOfSeveral && cwd !== undefined && canTell(place),
  })
  const page = useRef<HTMLDivElement>(null)
  const [writesAtOnce, setWritesAtOnce] = useAtom(writesAtOnceAtom)
  useEffect(() => {
    if (!writesAtOnce) return
    setWritesAtOnce(false)
    page.current?.querySelector("textarea")?.focus({ preventScroll: true })
  }, [writesAtOnce, setWritesAtOnce])
  const mentions = useMentions(place, draft)
  const used = new Set(sessions.flatMap((session) => (session.noFolder ? [] : [session.cwd])))
  // Who is new here has worked with the agent in a terminal, and is not to look for the folder.
  const earlier = useEarlier(place, offered && used.size < RECENT ? [offered.id] : NO_MORE)
  const folders = new Set([...used, ...foldersIn(earlier.chats)])
  // Who comes back while it is still on its way sees it, too.
  const [first, setFirst] = useState(() => (written[0].starting ? firstOf(promptOf(written[0])) : undefined))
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
  if (first && offered && written[0].starting)
    return (
      <div className="flex h-full min-w-0 flex-1">
        <div ref={page} data-chat={NEW_CHAT} className="relative flex h-full min-w-0 flex-1 flex-col">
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
      </div>
    )
  const namesSpace = !agent && kind === "session" && place.view.protocol >= NAMED_SPACES_SINCE
  const pastChats = agent && <PastChatsButton place={place} agent={agent.id} />
  const moreFolders = agent &&
    cwd !== undefined &&
    place.view.protocol >= FOLDERS_SINCE &&
    (state.takesFolders || more.length > 0) && (
      <MoreFolders place={place} cwd={cwd} folders={more} recent={[...folders]} onChange={setMore} large />
    )
  return (
    // Files can be dropped anywhere on the page.
    <div ref={page} data-chat={NEW_CHAT} className="flex h-full min-w-0 flex-1 flex-col">
      <div
        ref={top.ref}
        aria-hidden
        className="pointer-events-none invisible absolute pt-[var(--stack-inset-top,0px)]"
      />
      {/* On a wide screen its row beside it is the title. */}
      <Page untitled={!phone} over={phone}>
        <div
          data-slot="chat-start"
          data-settings={floats && agent ? "inside" : undefined}
          className="flex w-full flex-1 flex-col px-[max(1rem,calc(50%-24rem))]"
        >
          <div
            className={`flex flex-1 flex-col justify-center gap-4 py-4 ${phone ? "items-start in-data-keyboard-tight:not-focus-within:hidden" : "items-center in-data-keyboard-tight:not-focus-within:not-has-data-popup-open:hidden"}`}
          >
            {/* What was sent goes where it says now. */}
            <h2 data-slot={phone ? "new-sentence" : "new-things"} inert={written[0].starting}>
              <span>
                <span className={phone ? "" : "sr-only"}>{agent ? "Ask " : "Open "}</span>
                <AgentPicker
                  agents={agents}
                  value={agent ?? (kind === "session" ? kind : "terminal")}
                  hasSession={hasSession}
                  onChange={(value) => {
                    if (typeof value !== "string") setAgentId(value.agent)
                    onKind(typeof value === "string" ? value : "chat")
                  }}
                  large={!phone}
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
                  id={folder.id}
                  recent={[...folders].slice(0, RECENT)}
                  onChange={(path) => {
                    folder.choose(path)
                    setMore(
                      path === undefined
                        ? NO_MORE
                        : (now) => (now.includes(path) ? now.filter((one) => one !== path) : now),
                    )
                  }}
                  large={!phone}
                />
              </span>
            </h2>
            {/* Right after the sentence: there is nothing to write, which the foot of the page is for. */}
            {!agent && kind === "session" && (
              <div className={`mt-2 flex flex-col gap-3 ${phone ? "self-stretch" : "items-center"}`}>
                {namesSpace && <SpaceName />}
                <SessionStart place={place} folder={folder} />
              </div>
            )}
            {/* They come later than the rest, which stays where it is. */}
            <div
              className={`flex min-h-9 max-w-full flex-wrap items-center ${phone ? "-mt-1 -ml-2" : "justify-center"}`}
            >
              {moreFolders}
              {pastChats}
            </div>
          </div>
          {/* In a low window it stays in sight, with its pictures too, over the end of what is above. */}
          <div
            ref={holdFoot}
            data-slot="new-foot"
            className="mt-auto flex-none text-base md:not-in-data-keyboard-tight:sticky! md:not-in-data-keyboard-tight:bottom-4"
          >
            {setUp && offered && !written[0].starting && (
              <SetUpNotice place={place} setUp={setUp} onSetUp={() => prepare(offered.id)} />
            )}
            {agent && outdated && !written[0].starting && <OutdatedNotice place={place} {...outdated} />}
            {agent && cwd !== undefined && !outdated && !written[0].starting && (
              <NewerNotice key={`${placeKey(place)} ${cwd}`} place={place} path={cwd} onWorkThere={onComputer} />
            )}
            {agent && !written[0].starting && <FirstStep place={place} agent={agent} />}
            {agent ? (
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
              />
            ) : (
              <>
                {!offered && <AgentsToGet place={place} />}
                {kind === "terminal" && <TerminalStart place={place} folder={folder} />}
              </>
            )}
          </div>
        </div>
      </Page>
    </div>
  )
}
