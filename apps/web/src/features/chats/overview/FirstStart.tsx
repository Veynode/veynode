import { useQuery } from "@tanstack/react-query"
import type { AgentInfo } from "@veynode/protocol"
import { Action, Actions, Button, Skeleton, Spinner, whenOf } from "@veynode/ui"
import { CheckIcon, ChevronRightIcon, FolderSearchIcon, HistoryIcon, StoreIcon } from "lucide-react"
import { useSetAtom } from "jotai"
import type { ReactNode } from "react"

import { type Place, placeKey } from "../../../data/nodes"
import { useAppNavigator } from "../../../navigation"
import { AgentIcon } from "../../../shell/AgentIcon"
import { agentsQuery, lackOf, useAgentSignIn, useAgentUpdate } from "../../../shell/agent-sign-in"
import { FolderIcon } from "../../../shell/FolderIcon"
import { choosesFolderAtom, startWith, writesAtOnceAtom } from "../../../shell/new-chat"
import { foldersIn } from "../../agents/earlier"
import { folderName } from "../../agents/folder-name"
import { useImport } from "../../agents/PastChats"
import { type EarlierChat, useEarlier } from "../../agents/use-earlier"
import { useInstall } from "../../agents/use-install"

/** So many of each, and one row more that leads to the others. */
const SHOWN = 4

/**
 * Over the computers, and in place of the three columns, until there is a chat: which agents are ready, the folders the
 * person works in, and what they last asked an agent in a terminal. Each row begins a chat.
 */
export function FirstStart({ place }: { place: Place }) {
  const navigator = useAppNavigator()
  // The composer and the choice of a folder are under it, on this very page.
  const setWritesAtOnce = useSetAtom(writesAtOnceAtom)
  const setChoosesFolder = useSetAtom(choosesFolderAtom)
  const { data: agents } = useQuery(agentsQuery(place))
  const { chats, isReading } = useEarlier(
    place,
    place.view.agents.map(({ id }) => id),
  )
  const folders = foldersIn(chats).slice(0, SHOWN)
  const last = chats[0]
  const isReady = ({ id, installed }: AgentInfo) => installed && !lackOf(agents, id)
  // Those that are here first, and of these the ready ones.
  const rank = (agent: AgentInfo) => (isReady(agent) ? 0 : agent.installed ? 1 : 2)
  const shown = agents
    ?.filter(({ installed, installs }) => installed || installs)
    .toSorted((a, b) => rank(a) - rank(b))
    .slice(0, SHOWN)
  const more = <ChevronRightIcon className="size-4 flex-none text-muted-foreground" />
  return (
    <div data-slot="first-start">
      <header>
        <h2>Start your first chat</h2>
        <Button onClick={() => setWritesAtOnce(true)}>New chat</Button>
      </header>
      <Column title="Agents on this computer" isWaiting={!shown}>
        {shown?.map((agent) => (
          <AgentRow key={agent.id} place={place} agent={agent} lack={lackOf(agents, agent.id)} />
        ))}
        <Action icon={<StoreIcon />} name="More agents" end={more} onClick={() => navigator.openOverlay("store")} />
      </Column>
      <Column title="Start in a folder" isWaiting={isReading}>
        {folders.map((folder) => {
          const { agent, updatedAt } = chats.find(({ cwd }) => cwd === folder)!
          return (
            <Action
              key={folder}
              icon={<FolderIcon place={place} path={folder} size="row" />}
              name={<Name title={folder}>{folderName(folder)}</Name>}
              end={<When at={updatedAt} />}
              onClick={() => navigator.to("/new", {}, { search: { agent, folder, on: placeKey(place) } })}
            />
          )
        })}
        <Action
          icon={<FolderSearchIcon />}
          name={folders.length > 0 ? "Another folder" : "Choose a folder"}
          end={more}
          onClick={() => setChoosesFolder(true)}
        />
      </Column>
      <Column title="Go on from a terminal" isWaiting={isReading}>
        {last ? (
          <>
            {chats.slice(0, SHOWN).map((chat) => (
              <EarlierRow key={`${chat.agent} ${chat.id}`} place={place} chat={chat} />
            ))}
            <Action
              icon={<HistoryIcon />}
              name="Earlier chats"
              end={more}
              onClick={() =>
                navigator.openOverlay("history", {
                  param: place.id === undefined ? last.agent : `${last.agent}:${place.id}`,
                })
              }
            />
          </>
        ) : undefined}
      </Column>
    </div>
  )
}

/** Its rows come all at once. Until then their place is there. */
function Column({ title, isWaiting, children }: { title: string; isWaiting: boolean; children: ReactNode }) {
  return (
    <section aria-busy={isWaiting}>
      <h3>{title}</h3>
      {isWaiting ? (
        <Skeleton className="h-[280px] rounded-(--corner-card)" />
      ) : children ? (
        <Actions>{children}</Actions>
      ) : (
        <p>What you ask an agent in a terminal is here, to go on with</p>
      )}
    </section>
  )
}

const Name = ({ title, children }: { title: string; children: ReactNode }) => (
  <span className="block truncate" title={title}>
    {children}
  </span>
)

const When = ({ at }: { at: number }) =>
  at > 0 && <span className="flex-none text-muted-foreground tabular-nums">{whenOf(at)}</span>

/** Ready to chat, or what it lacks: a press does that first. */
function AgentRow({ place, agent, lack }: { place: Place; agent: AgentInfo; lack: ReturnType<typeof lackOf> }) {
  const { id, name, installed } = agent
  const navigator = useAppNavigator()
  const { install, isInstalling, canInstall } = useInstall(place, agent)
  const { update, isUpdating } = useAgentUpdate(place, id)
  const signIn = useAgentSignIn(place)
  const isBusy = isInstalling || isUpdating
  const [does, act] = !installed
    ? ["Install", install]
    : lack === "update"
      ? ["Update", update]
      : lack === "signIn"
        ? ["Sign in", () => signIn(id)]
        : [undefined, () => startWith(navigator, place, id)]
  return (
    <Action
      icon={<AgentIcon agent={id} size="row" />}
      name={name}
      end={
        isBusy ? (
          <Spinner className="text-muted-foreground" />
        ) : (
          <span className="flex flex-none items-center gap-1 text-muted-foreground">
            {!does && <CheckIcon className="size-4" aria-hidden />}
            {does ?? "Ready"}
          </span>
        )
      }
      disabled={isBusy || (!installed && !canInstall)}
      onClick={act}
    />
  )
}

function EarlierRow({ place, chat }: { place: Place; chat: EarlierChat }) {
  const { id, agent, title, cwd, updatedAt } = chat
  const { choose, importing } = useImport(place, agent, () => {})
  return (
    <Action
      icon={<AgentIcon agent={agent} size="row" />}
      name={<Name title={cwd}>{title || "Untitled chat"}</Name>}
      end={importing ? <Spinner className="text-muted-foreground" /> : <When at={updatedAt} />}
      disabled={importing !== undefined}
      onClick={() => choose(id)}
    />
  )
}
