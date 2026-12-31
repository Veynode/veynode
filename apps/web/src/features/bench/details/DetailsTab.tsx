import { useMutation } from "@tanstack/react-query"
import { contextInWords, GoalRow, limitInWords, modelNameOf, TaskRow, tasksOf, WakeRow } from "@veynode/chat"
import { usePage } from "@veynode/navigation/react"
import {
  type Allowed,
  FOLDERS_SINCE,
  isOfSite,
  type McpServerInfo,
  type Session,
  type SessionState,
  serverOfKey,
} from "@veynode/protocol"
import { Badge, Button, fileSticker, Spinner, Sticker, type StickerKind, UsageLines } from "@veynode/ui"
import { heightSample, VirtualList } from "@veynode/virtual-list"
import { useSetAtom } from "jotai"
import { ChevronDownIcon, PlusIcon, XIcon } from "lucide-react"
import { type ReactNode, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"

import { usePlace, usePlaceAt, usePlaces } from "../../../data/node"
import { useOfSession } from "../../../data/use-session"
import { isPlaceHeld, type Place, placeKey } from "../../../data/nodes"
import { nodeMutation } from "../../../data/queries"
import { useAppNavigator } from "../../../navigation"
import { AgentIcon } from "../../../shell/AgentIcon"
import { AppIcon, SessionAppIcon } from "../../../shell/AppIcon"
import { ComputerIcon } from "../../../shell/ComputerIcon"
import { FolderIcon } from "../../../shell/FolderIcon"
import { Problem } from "../../../shell/Problem"
import { UpdateMark } from "../../../shell/UpdateMark"
import { badgeLabelOf, isUnderWay, updateStateOf, useUpdateStep, wordsOf } from "../../../shell/update-state"
import { useServerSignIn, whyNoSignIn } from "../../../shell/server-sign-in"
import { tell } from "../../../shell/tell"
import { filesByLast } from "../chat-edits"
import { lentServers } from "../offered-apps"
import { splitPath } from "../paths"
import { useAll } from "../use-all"
import { useEditingCalls } from "../use-editing-calls"
import { useGit } from "../use-git"
import { useQuota } from "../use-quota"
import { useBenchTabs, useShowFolder } from "../use-tabs"
import { useTalk } from "../use-talk"
import { shownItemAtom, useOpenTask, useTaskActions, useTaskChats } from "../use-tasks"

const sticker = (kind: StickerKind) => <Sticker kind={kind} size={20} flat={false} />

/** On a phone everything here is as large as in the settings. */
const buttonLook = "max-md:text-base"

const MOST_TASKS = 5
const MOST_ALLOWED = 5
const MOST_FILES = 5

/** What there is to know of a session: what it does and changed, then where it works and what it can use. */
export function DetailsTab({ session }: { session: Session }) {
  const { id, cwd, noFolder } = session
  const place = usePlace(id)
  const {
    name,
    view: { agents },
  } = place
  const navigator = useAppNavigator()
  const updateStep = useUpdateStep(place)
  const state = useOfSession(id, (view) => view.state)
  const { open } = useBenchTabs(id)
  const showFolder = useShowFolder(id)
  const git = useGit(id)
  const [folder, parent] = splitPath(cwd)
  const chats = useTaskChats(id)
  const tasks = useMemo(
    () => tasksOf([...chats, ...(state.tasks ?? [])], state.endedTasks),
    [chats, state.tasks, state.endedTasks],
  )
  const taskActions = useTaskActions(id)
  const openTask = useOpenTask(id)
  const show = useSetAtom(shownItemAtom)
  const talk = useTalk()
  const openGit = () => open({ kind: "own", app: "git" })
  const { usable, troubled } = useServers(place)
  const isTroubled = session.agent !== undefined && troubled > 0
  // The agent's: a terminal's programs have their own.
  const servers = session.agent !== undefined && usable.length > 0 && (
    <LongSection
      title="MCP servers"
      most={troubled}
      more={`${usable.length - troubled} available`}
      items={usable}
      keyOf={(one) => `${placeKey(one.place)} ${one.server.name}`}
    >
      {(one) => (one.place === place ? <Server {...one} /> : <Lent {...one} />)}
    </LongSection>
  )
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-6 max-md:pr-[max(24px,var(--stack-inset-right,0px))] max-md:pl-[max(24px,var(--stack-inset-left,0px))] pb-[calc(var(--stack-inset-bottom,0px)+16px)]">
      {talk.mark}
      {isTroubled && servers}
      {state.goal && (
        <Section title="Goal">
          <div className={nextLook}>
            <GoalRow goal={state.goal} onGoal={taskActions.onGoal} />
          </div>
        </Section>
      )}
      {state.wakes && state.wakes.length > 0 && (
        <Section title="Goes on by itself">
          {state.wakes.map((wake) => (
            <div key={`${wake.at} ${wake.what}`} className={nextLook}>
              <WakeRow wake={wake} />
            </div>
          ))}
        </Section>
      )}
      {tasks.length > 0 && (
        <LongSection title="Background tasks" most={MOST_TASKS} items={tasks} keyOf={(task) => task.id} row="task">
          {(task) => (
            <div className={taskLook}>
              <TaskRow
                {...taskActions}
                task={task}
                agentIcon={<AgentIcon agent={session.agent} />}
                onOpen={
                  task.chat?.onOpen ??
                  (task.workflow
                    ? () => {
                        show({ sessionId: id, id: task.workflow!.toolCallId })
                        talk.show()
                      }
                    : openTask && (() => openTask(task.id)))
                }
              />
            </div>
          )}
        </LongSection>
      )}
      <Files session={session} onReview={git ? openGit : undefined} />
      {session.agent !== undefined && <Usage session={session} context={state.usage} />}
      <Section title="Environment">
        <Row
          icon={<ComputerIcon place={place} size={20} />}
          name={name}
          detail={updateStep ? wordsOf(place, updateStep) : undefined}
          value={
            updateStep &&
            (isUnderWay(updateStep) ? (
              <UpdateMark step={updateStep} />
            ) : (
              <Badge
                data-tone={updateStateOf(updateStep) === "failed" ? undefined : "attention"}
                variant={updateStateOf(updateStep) === "failed" ? "destructive" : "default"}
              >
                {badgeLabelOf(updateStep)}
              </Badge>
            ))
          }
          onClick={updateStep ? () => navigator.openOverlay("update-computer", { param: placeKey(place) }) : undefined}
        />
        <Row
          icon={<FolderIcon place={place} path={noFolder ? undefined : cwd} size={20} flat={false} />}
          {...(noFolder
            ? { name: "No folder" }
            : { name: folder, detail: parent, title: cwd, onClick: () => showFolder(cwd) })}
        />
        {session.agent !== undefined && !noFolder && (
          <Folders place={place} session={session} canAdd={state.takesFolders ?? false} />
        )}
        {git && (
          <Row
            icon={sticker("git")}
            name={git.branch ?? "No branch"}
            detail={git.uncommitted.total > 0 ? "uncommitted" : undefined}
            value={<Counts {...git.uncommitted} />}
            onClick={openGit}
          />
        )}
        {session.agent !== undefined && (
          <Row
            icon={<AgentIcon agent={session.agent} size={16} />}
            name={agents.find((agent) => agent.id === session.agent)?.name ?? session.agent}
            detail={modelNameOf(state.config)}
          />
        )}
      </Section>
      {!isTroubled && servers}
      {/* Not what an agent allows itself, by its own settings: nobody here knows of that. */}
      {state.allowed && state.allowed.length > 0 && (
        <LongSection
          title="Always allowed in this chat"
          most={MOST_ALLOWED}
          items={state.allowed}
          keyOf={(allowed) => allowed.id}
        >
          {(allowed) => <AllowedRow place={place} sessionId={id} allowed={allowed} />}
        </LongSection>
      )}
    </div>
  )
}

/** The files the agent said it changed here. What a command did to one is not known. */
function Files({ session: { id, cwd }, onReview }: { session: Session; onReview: (() => void) | undefined }) {
  const calls = useEditingCalls(useAll(id, "edits").all)
  const { open } = useBenchTabs(id)
  const files = useMemo(() => filesByLast(calls, cwd), [calls, cwd])
  const twins = useMemo(() => {
    const seen = new Set<string>()
    const names = files.map(({ path }) => splitPath(path)[0])
    return new Set(names.filter((name) => seen.has(name) || !seen.add(name)))
  }, [files])
  if (files.length === 0) return null
  return (
    <LongSection
      title="Files"
      most={MOST_FILES}
      items={files}
      keyOf={({ path }) => path}
      end={
        onReview ? (
          <Button variant="secondary" size="sm" className={buttonLook} onClick={onReview}>
            Review
          </Button>
        ) : null
      }
    >
      {({ path, isNew, isThere, added, deleted }) => {
        const [name, folder] = splitPath(path)
        return (
          <Row
            icon={sticker(fileSticker(path))}
            name={name}
            detail={folder}
            // A phone has no room for it, but where it tells two files apart.
            isDetailSpare={!twins.has(name)}
            title={path}
            value={
              <>
                {isNew && <Badge variant="secondary">New</Badge>}
                <Counts added={added} deleted={deleted} />
              </>
            }
            onClick={isThere ? () => open({ kind: "file", path }) : undefined}
          />
        )
      }}
    </LongSection>
  )
}

const Counts = ({ added, deleted }: { added: number; deleted: number }) => (
  <span className="flex gap-1.5 tabular-nums">
    {added > 0 && <span className="text-(--done)">+{added.toLocaleString("en-US")}</span>}
    {deleted > 0 && <span className="text-(--failed)">−{deleted.toLocaleString("en-US")}</span>}
  </span>
)

/** How full its context is, and what is left of the account its agent runs on. */
function Usage({ session, context }: { session: Session; context: SessionState["usage"] }) {
  const { limits, note, asleep, isFetching, read } = useQuota(session, usePage().active)
  const [checked, setChecked] = useState(false)
  // Who has asked for it gets an answer.
  const isUntold = checked && !asleep && (limits === null || limits?.length === 0)
  const lines = [...(context ? [contextInWords(context)] : []), ...(limits ?? []).map(limitInWords)]
  if (lines.length === 0 && !asleep && !isUntold) return null
  return (
    <Section title="Usage">
      <div className="py-1 max-md:*:text-base">
        <UsageLines lines={lines} note={note} />
      </div>
      {(asleep || isUntold) && (
        <div className="flex h-8 items-center justify-between text-sm max-md:h-12 max-md:text-base">
          Plan usage
          {isUntold ? (
            <span className="text-muted-foreground">Not told by this agent</span>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className={`-mr-3 text-muted-foreground ${buttonLook}`}
              disabled={isFetching}
              onClick={() => void read().then(() => setChecked(true), tell)}
            >
              {isFetching ? <Spinner className="size-3.5" /> : "Check"}
            </Button>
          )}
        </div>
      )}
    </Section>
  )
}

const needsPerson = ({ status }: McpServerInfo) => status === "failed" || status === "sign_in"

/**
 * What the agent can use: the servers of this computer, and those of others that it does not have. The first ones,
 * `troubled` of them, need the person, or did while this page was open: one that is well again does not leave from
 * under the finger.
 */
function useServers(place: Place) {
  const places = usePlaces()
  const [known, setKnown] = useState<string[]>([])
  const own = place.view.servers.filter(({ switchedOff }) => !switchedOff)
  const news = own.filter((server) => needsPerson(server) && !known.includes(server.name))
  if (news.length > 0) setKnown([...known, ...news.map(({ name }) => name)])
  const isTroubled = (server: McpServerInfo) => needsPerson(server) || known.includes(server.name)
  const usable = [
    ...own.toSorted((a, b) => Number(isTroubled(b)) - Number(isTroubled(a))).map((server) => ({ place, server })),
    ...places
      .filter((other) => other !== place && isPlaceHeld(other))
      .flatMap((other) => lentServers(other, place).map((server) => ({ place: other, server }))),
  ]
  return { usable, troubled: own.filter(isTroubled).length }
}

type ServerProps = { place: Place; server: McpServerInfo }

function Server({ place, server }: ServerProps) {
  const { name, target, status, error } = server
  const connect = useMutation(nodeMutation("server/connect", place.node))
  const { signIn, isPending } = useServerSignIn(place)
  const whyNot = whyNoSignIn(place)
  return (
    <Row icon={<AppIcon place={place} server={name} size={20} />} name={name} title={target}>
      {status === "connecting" && <Spinner className="size-3.5 max-md:size-5" />}
      {status === "failed" && <Problem reason={error}>Not working</Problem>}
      {status === "failed" && (
        <Button
          variant="ghost"
          size="sm"
          className={`-mr-3 text-(--waiting) ${buttonLook}`}
          onClick={() => connect.mutate({ name })}
        >
          Reconnect
        </Button>
      )}
      {status === "sign_in" &&
        (whyNot === undefined ? (
          <Button
            variant="ghost"
            size="sm"
            className={`-mr-3 text-(--waiting) ${buttonLook}`}
            disabled={isPending}
            onClick={() => signIn(server)}
          >
            Sign in
          </Button>
        ) : (
          <Problem reason={whyNot}>Not signed in</Problem>
        ))}
    </Row>
  )
}

/** One of another computer, which the person has opened to agents there. */
function Lent({ place, server: { name } }: ServerProps) {
  const navigator = useAppNavigator()
  return (
    <Row
      icon={<AppIcon place={place} server={name} size={20} />}
      name={name}
      detail={place.name}
      onClick={() => navigator.openOverlay("settings", { param: "servers" })}
    />
  )
}

const allowedStickers = { app: "store", site: "globe", chat: "newChat", computer: "monitor" } as const

type AllowedRowProps = { place: Place; sessionId: string; allowed: Allowed }

function AllowedRow({ place, sessionId, allowed: { id, title, about, site, server: key, isYours } }: AllowedRowProps) {
  const { name: server, of } = key === undefined ? {} : serverOfKey(key)
  const other = usePlaceAt(of)
  const whole = isYours ? `${title} in your own browser` : title
  const { mutate, isPending } = useMutation(nodeMutation("session/disallow", place.node))
  // It holds again once the person lets agents ask for that site.
  const isClosed = site !== undefined && place.view.config.web.closedToAgents.some((one) => isOfSite(site, one))
  const note = isClosed
    ? isYours
      ? "own browser, kept from agents"
      : "kept from agents"
    : isYours && "in your own browser"
  return (
    <Row
      icon={
        key === undefined ? (
          sticker(allowedStickers[about])
        ) : (
          <SessionAppIcon sessionId={sessionId} server={key} size={20} />
        )
      }
      name={
        note ? (
          // Whose browser it is is never cut off. On a phone it has a line of its own, in a row as high as the others.
          <span className="flex max-md:flex-col max-md:leading-5">
            <span className="truncate">{title}</span>
            <span className="flex-none whitespace-pre text-muted-foreground max-md:text-sm max-md:leading-5">
              <span className="max-md:hidden"> · </span>
              {note}
            </span>
          </span>
        ) : (
          title
        )
      }
      // What an agent may do on another computer says itself which one.
      detail={about === "app" && of !== undefined ? `${server} on ${other?.name ?? "another computer"}` : server}
      title={whole}
    >
      <Button
        variant="ghost"
        size="sm"
        className={`-mr-3 text-muted-foreground ${buttonLook}`}
        aria-label={`Remove ${whole}`}
        disabled={isPending}
        onClick={() => mutate({ sessionId, id })}
      >
        Remove
      </Button>
    </Row>
  )
}

/** Its rows have the room of a list beside them, which is the page's here. */
const nextLook = "-mx-2.5 max-md:-mx-6"

/** The others it works in, which can be changed here at any time. */
function Folders({ place, session, canAdd }: { place: Place; session: Session; canAdd: boolean }) {
  const { id, folders = [] } = session
  const navigator = useAppNavigator()
  const { mutate, isPending } = useMutation(nodeMutation("session/folders", place.node))
  return (
    <>
      {folders.map((path) => (
        <Row
          key={path}
          icon={<FolderIcon place={place} path={path} size={20} flat={false} />}
          name={splitPath(path)[0]}
          detail={splitPath(path)[1]}
          title={path}
        >
          <Button
            variant="ghost"
            size="icon-sm"
            className="-mr-2 text-muted-foreground"
            aria-label={`Leave out ${splitPath(path)[0]}`}
            disabled={isPending}
            onClick={() => mutate({ sessionId: id, folders: folders.filter((one) => one !== path) })}
          >
            <XIcon />
          </Button>
        </Row>
      ))}
      {canAdd && place.view.protocol >= FOLDERS_SINCE && (
        <Row
          icon={<PlusIcon className="size-4 text-muted-foreground" />}
          name="Add a folder"
          onClick={() => navigator.openOverlay("add-folder", { param: id })}
        />
      )}
    </>
  )
}

const sectionLook = "border-b border-border/60 py-3 last:border-b-0"

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={sectionLook}>
      <h2 className="flex h-8 items-center text-sm font-medium max-md:h-10 max-md:text-base">{title}</h2>
      {children}
    </section>
  )
}

type LongSectionProps<T> = {
  title: string
  /** So many rows are there at first, the others when they are asked for. */
  most: number
  items: T[]
  keyOf: (item: T) => string
  row?: keyof typeof samples
  /** What the button for the others says, instead of that there are more. */
  more?: string
  /** At the end of its title. The button for the others is under the rows then, until they are there. */
  end?: ReactNode
  children: (item: T) => ReactNode
}

function LongSection<T>({ title, most, items, keyOf, row = "line", more, end, children }: LongSectionProps<T>) {
  const [all, setAll] = useState(false)
  const section = useRef<HTMLElement>(null)
  const isUnder = end !== undefined && !all
  const toggle = () => {
    flushSync(() => setAll(!all))
    // Folded from far down, its title would be above what is seen.
    if (all) section.current?.scrollIntoView({ block: "nearest" })
    // It may be another button now, at the other end of the rows.
    section.current?.querySelector<HTMLElement>("[data-toggle]")?.focus({ preventScroll: true })
  }
  const button = items.length > most && (
    <Button
      data-toggle
      variant="ghost"
      size="sm"
      className={`${isUnder ? "-ml-3" : end ? "" : "-mr-3"} font-normal text-muted-foreground not-hover:aria-expanded:bg-transparent aria-expanded:text-muted-foreground ${buttonLook}`}
      aria-expanded={all}
      data-panel-open={all || undefined}
      onClick={toggle}
    >
      {more ?? (all ? "Show less" : isUnder ? `Show ${items.length - most} more` : "Show more")}
      {more && <ChevronDownIcon data-chevron className="size-3.5" />}
    </Button>
  )
  return (
    <section ref={section} aria-label={title} className={sectionLook}>
      {/* It stays while its rows go by, to fold them from anywhere. */}
      <div className="sticky top-0 z-10 flex h-8 items-center justify-between bg-background max-md:h-10">
        <h2 className="text-sm font-medium max-md:text-base">{title}</h2>
        <div className="flex items-center gap-1">
          {!isUnder && button}
          {end}
        </div>
      </div>
      {all ? (
        <VirtualList items={items} keyOf={keyOf} samples={samples} height={(_item, _width, by) => by[row]}>
          {children}
        </VirtualList>
      ) : (
        <ul>
          {items.slice(0, most).map((item) => (
            <li key={keyOf(item)}>{children(item)}</li>
          ))}
        </ul>
      )}
      {isUnder && button}
    </section>
  )
}

/** Its columns are those of the other rows, its icon as large as theirs, and its ground reaches past them as a button's. */
const taskLook =
  "-ml-2.5 -mr-2 *:pr-2! [&_[data-slot=button]]:-mr-[11px] [--side:8px] [--task-end:end] [--task-gap:10px] [--task-icon:20px] max-md:[--task-icon:28px]"

/** All rows of a section are as high as one of these. */
const samples = {
  line: heightSample(<Row icon={sticker("doc")} name="Sample" />),
  task: heightSample(<TaskRow task={{ id: "", title: "Sample", kind: "command", canStop: false }} agentIcon={null} />),
}

type RowProps = {
  /** A sticker of 20px, or an agent's mark of 16px. On a phone the row makes them larger. */
  icon: ReactNode
  name: ReactNode
  /** After the name, quieter. */
  detail?: string | undefined
  /** A phone leaves that out. */
  isDetailSpare?: boolean
  /** All of it, where the row has room for a part. */
  title?: string | undefined
  /** At the end, and pressed with the row. */
  value?: ReactNode
  onClick?: (() => void) | undefined
  /** After that: how it is, or what to do about it. */
  children?: ReactNode
}

function Row({ icon, name, detail, isDetailSpare, title, value, onClick, children }: RowProps) {
  const line = (
    <>
      {/* A sticker's outline needs more room than a mark. The words stand where they would after the mark. */}
      <span className="-mx-0.5 grid size-5 flex-none place-items-center max-md:size-7 max-md:*:size-6! max-md:*:data-sticker:size-7!">
        {icon}
      </span>
      <span className="min-w-0 truncate">
        {name}
        {detail && <span className={`text-muted-foreground ${isDetailSpare ? "max-md:hidden" : ""}`}> · {detail}</span>}
      </span>
      {value && <span className="ml-auto flex flex-none items-center gap-2">{value}</span>}
    </>
  )
  return (
    <div className="flex items-center gap-2" title={title}>
      {onClick ? (
        // Its icon stands under the others', its ground (and the button's border of 1px) reaches past them.
        <Button
          data-wide
          variant="ghost"
          className="-mx-[9px] h-8 min-w-0 flex-1 justify-start gap-3 px-2 font-normal md:pointer-coarse:h-10 max-md:h-12 max-md:text-base"
          onClick={onClick}
        >
          {line}
        </Button>
      ) : (
        <div className="flex h-8 min-w-0 flex-1 items-center gap-3 text-sm md:pointer-coarse:h-10 max-md:h-12 max-md:text-base">
          {line}
        </div>
      )}
      {children}
    </div>
  )
}
