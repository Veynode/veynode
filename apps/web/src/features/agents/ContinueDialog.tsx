import { useQuery } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import type { EnvChange, Params, PlacesThere, Session } from "@veynode/protocol"
import {
  Action,
  Actions,
  Button,
  DialogFooter,
  DialogHeader,
  DialogScroll,
  DialogTitle,
  PageRow,
  Spinner,
  Sticker,
  SwitchAction,
} from "@veynode/ui"
import { useAtom, useAtomValue } from "jotai"
import { useState } from "react"

import { useAnySession } from "../../data/node"
import { type Place, placeKey } from "../../data/nodes"
import { AgentIcon } from "../../shell/AgentIcon"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { FolderIcon } from "../../shell/FolderIcon"
import { useWhyMissing } from "../../shell/use-session-of"
import { homely } from "../../shell/homely"
import { namedAgentsQuery } from "../bench/list-queries"
import { tabIn } from "../bench/tab-menu"
import { bytesInWords } from "@veynode/chat"
import { aboutQuery, canSetUp } from "./about-project"
import { madeUuid } from "../../data/node"
import { BringSwitches } from "./SetUpChoices"
import { computerInWords, computerName, folderName } from "./folder-name"
import { FolderChoices } from "./FolderPicker"
import { bringsEnvAtom, installsAtom, targetAtom } from "./move-choices"
import { placesQuery } from "./queries"
import { NAMES } from "./SessionActions"
import { useContinue } from "./use-continue"

const RECENT = 5
const TAKEN = {
  changes: "Has changes that are not committed",
  work: "An agent is at work in it",
} satisfies Record<NonNullable<PlacesThere["taken"]>, string>
const NOT_BACK = {
  changes: "Where this chat was, but it has changed since",
  work: TAKEN.work,
  chat: "Where this chat was, but that has gone on since",
  unread: "Where this chat was, but it cannot be read now",
  branch: "Where this chat was, on another branch",
} satisfies Record<NonNullable<NonNullable<PlacesThere["back"]>["taken"]>, string>

const ENV_CHANGES = {
  new: "Git ignores it, and it may have keys in it",
  changed: "With the one from here",
  both: "What is new there would be lost",
} satisfies Record<EnvChange["is"], string>

/**
 * Has a chat go on at another computer: which, in which folder, and with which agent. The overlay is about
 * `<session>`, or `<session>:<computer>` once that is chosen.
 */
export const ContinueDialog: OverlayComponent = ({ overlay, close }) => {
  const { sessionId, tabId: key } = tabIn(overlay.param)
  const session = useAnySession(sessionId)
  const missing = useWhyMissing() ?? "Connecting"
  const move = useContinue(session, { replace: true })
  const place = move?.places.find((one) => placeKey(one) === key)
  if (!session || !move)
    return (
      <DialogHeader>
        <DialogTitle>{session ? "This chat cannot go on elsewhere now" : missing}</DialogTitle>
      </DialogHeader>
    )
  if (place && move.canTake(place))
    return <Choices key={key} session={session} move={move} place={place} close={close} />
  return (
    <>
      <DialogHeader>
        <DialogTitle>{NAMES.move}</DialogTitle>
      </DialogHeader>
      <Actions>
        {move.places.map((one) => (
          <Action
            key={placeKey(one)}
            icon={<ComputerIcon place={one} size={20} />}
            name={computerName(one)}
            end={<span className="flex-none text-muted-foreground">{move.whyNot(one)}</span>}
            disabled={!move.canTake(one)}
            onClick={() => move.choose(one)}
          />
        ))}
      </Actions>
    </>
  )
}

type ChoicesProps = {
  session: Session
  move: NonNullable<ReturnType<typeof useContinue>>
  place: Place
  close: () => void
}

function Choices({ session, move, place, close }: ChoicesProps) {
  const [asks, setAsks] = useState<"folder" | "agent">()
  const target = useAtomValue(targetAtom)
  const chosen = target?.sessionId === session.id ? target : undefined
  const [near, setNear] = useState(chosen?.near)
  const [wanted, setInto] = useState<Params<"session/move">["into"] | undefined>(chosen?.into)
  const { agents, sessions } = place.view
  const [chosenAgent, setChosenAgent] = useState<string>()
  const agentName = move.here.view.agents.find(({ id }) => id === session.agent)?.name ?? "its agent"
  const { data: found, error } = useQuery(placesQuery(move.here, session.id, place.view.device!, near))
  // It is not there: then it comes along, into the folder that was chosen.
  const comes = found === null && canSetUp(move.here, place)
  const { data: about, error: silent } = useQuery({ ...aboutQuery(move.here, session.cwd), enabled: comes })
  const brings = comes ? (about ?? undefined) : undefined
  const back = found?.back
  /** Not a second time where the chat was before. */
  const hasCopy = found && found.copy !== back?.folder
  const can = { back: back !== undefined && !back.taken, copy: hasCopy && found.taken === undefined, beside: true }
  // Who chose a folder does not mean the one it was in.
  const usual = can.back && near === undefined ? "back" : "beside"
  const into = wanted && can[wanted] ? wanted : usual
  const agentId = chosenAgent ?? (into === "back" ? back?.agent : undefined) ?? session.agent
  const agent = agents.find(({ id }) => id === agentId) ?? agents[0]!
  const name = computerInWords(place)
  const { data: named = [] } = useQuery(namedAgentsQuery(place))
  const isSignedOut = (id: string) => named.some((one) => one.id === id && one.signedOut)
  const [bringsEnv, setBringsEnv] = useAtom(bringsEnvAtom)
  const [installs, setInstalls] = useAtom(installsAtom)
  const [replaced, setReplaced] = useState<string[]>([])
  // Where it was before, both are there already, but may be old.
  const isNew = into !== "back"
  const env = (isNew && (found?.env ?? brings?.env)) || []
  const changes = (!isNew && back?.env) || []
  const command = isNew ? (found ? found.installs : brings?.installs) : back?.installs
  // In a terminal it may be at work too, which only its computer can see.
  const waits = move.isBusy || found?.elsewhere !== undefined

  if (asks === "folder") {
    const used = sessions.flatMap(({ cwd, noFolder }) => (noFolder ? [] : [cwd]))
    return (
      // As high in every folder: what a finger is about to press stays where it is.
      <div className="grid h-[32rem] max-h-full grid-rows-[auto_minmax(0,1fr)_auto] gap-4">
        <FolderChoices
          place={place}
          value={undefined}
          recent={[...new Set(used)].slice(0, RECENT)}
          title={`Folder on ${name}`}
          onChoose={(path) => {
            setNear(path)
            setInto(undefined)
            setAsks(undefined)
          }}
        />
      </div>
    )
  }
  if (asks === "agent")
    return (
      <>
        <DialogHeader>
          <DialogTitle>{NAMES.agent}</DialogTitle>
        </DialogHeader>
        <Actions>
          {agents.map((one) => (
            <Action
              key={one.id}
              icon={<AgentIcon agent={one.id} />}
              name={one.name}
              end={isSignedOut(one.id) && <span className="flex-none text-muted-foreground">Not signed in</span>}
              chosen={one.id === agent.id}
              onClick={() => {
                setChosenAgent(one.id)
                setAsks(undefined)
              }}
            />
          ))}
        </Actions>
      </>
    )
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {NAMES.move} {name}
        </DialogTitle>
      </DialogHeader>
      <DialogScroll className="flex flex-col gap-3 *:flex-none">
        {(found === undefined || (comes && about === undefined && !silent)) && !error && (
          <div className="flex h-29 items-center justify-center">
            <Spinner />
          </div>
        )}
        {(error || (found === null && (!comes || silent || about === null))) && (
          <p role="alert" className="px-3.5 text-sm text-muted-foreground">
            {(error ?? silent)?.message ??
              `This repository was not found on ${name}. Choose its folder, or clone it there first.`}
          </p>
        )}
        {found && found.asks.length > 0 && <p className="px-3.5 text-sm break-words">{found.asks.join(" ")}</p>}
        {/* Before the folders: on a phone it would be out of sight, and it is what the person is asked. */}
        {changes.length > 0 && (
          <Actions>
            {changes.map(({ path, is }) => (
              <SwitchAction
                key={path}
                name={is === "new" ? `Bring ${path} along` : `Replace ${path} there`}
                detail={ENV_CHANGES[is]}
                checked={replaced.includes(path)}
                onChange={(on) => setReplaced((all) => (on ? [...all, path] : all.filter((one) => one !== path)))}
              />
            ))}
          </Actions>
        )}
        <Actions>
          {back && (
            <Action
              icon={<FolderIcon place={place} path={back.folder} size="row" />}
              name={folderName(back.folder)}
              detail={back.taken ? NOT_BACK[back.taken] : "Where this chat was"}
              chosen={into === "back"}
              disabled={back.taken !== undefined}
              onClick={() => setInto("back")}
            />
          )}
          {found && (
            <Action
              icon={<Sticker kind="folder" size="row" />}
              name={folderName(found.beside)}
              detail="New folder"
              chosen={into === "beside"}
              onClick={() => setInto("beside")}
            />
          )}
          {hasCopy && (
            <Action
              icon={<FolderIcon place={place} path={found.copy} size="row" />}
              name={folderName(found.copy)}
              detail={found.taken ? TAKEN[found.taken] : "The folder that is there, on a new branch"}
              chosen={into === "copy"}
              disabled={found.taken !== undefined}
              onClick={() => setInto("copy")}
            />
          )}
          {brings && (
            <Action
              icon={<Sticker kind="folder" size="row" />}
              name={brings.name}
              detail={`${near ? `Comes into ${homely(near)}` : "Not there yet, comes along"} · ${bytesInWords(brings.bytes)}`}
              chosen
              onClick={() => {}}
            />
          )}
          <PageRow
            icon={<Sticker kind="folder" size="row" />}
            name="Another folder"
            value={near && folderName(near)}
            onClick={() => setAsks("folder")}
          />
        </Actions>
        <Actions>
          <PageRow
            icon={<AgentIcon agent={agent.id} />}
            name={NAMES.agent}
            value={agent.name}
            disabled={agents.length < 2}
            onClick={() => setAsks("agent")}
          />
        </Actions>
        {isSignedOut(agent.id) && (
          <p className="px-3.5 text-sm text-muted-foreground">
            {agent.name} is not signed in on {name}.
          </p>
        )}
        {(env.length > 0 || command) && (
          <Actions>
            <BringSwitches {...{ env, command, bringsEnv, setBringsEnv, installs, setInstalls }} />
          </Actions>
        )}
        {found && found.stays.length > 0 && (
          <p className="px-3.5 text-sm break-words text-muted-foreground">
            Stays on {computerInWords(move.here)}: {found.stays.join(", ")}
          </p>
        )}
        {waits && (
          <p className="px-3.5 text-sm text-muted-foreground">
            {found?.elsewhere === "asks"
              ? `${agentName} waits for you in a terminal. This chat goes once that is done.`
              : `It goes once ${agentName} is done.`}{" "}
            Keep {computerInWords(move.here)} open until then.
          </p>
        )}
      </DialogScroll>
      <DialogFooter>
        <Button
          size="lg"
          disabled={!found && !brings}
          onClick={() => {
            close()
            const how = {
              ...(brings
                ? { bring: { id: madeUuid(), under: near }, into: "copy" as const, agent: agent.id }
                : { near, into, agent: agent.id }),
              env: isNew
                ? (bringsEnv ? env : []).map((path) => ({ path, is: "new" as const }))
                : changes.filter(({ path }) => replaced.includes(path)),
              install: installs && command !== undefined,
            }
            // Its computer sees to that first, whoever looks.
            void move.start(place, how, waits || brings !== undefined)
          }}
        >
          {waits ? "Move when done" : "Move chat"}
        </Button>
      </DialogFooter>
    </>
  )
}
