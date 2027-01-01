import { useQuery, useQueryClient } from "@tanstack/react-query"
import { saidOf, spent, useSeconds } from "@veynode/chat"
import type { BackgroundTask, BenchTab, Session } from "@veynode/protocol"
import { Button, Sticker, Tooltip, TooltipContent } from "@veynode/ui"
import { SquareIcon, XIcon } from "lucide-react"
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react"

import { useAnySession, useOften } from "../../data/node"
import type { Place } from "../../data/nodes"
import { isBench, sessionPages, useAppNavigator } from "../../navigation"
import { AgentIcon } from "../../shell/AgentIcon"
import { connected } from "../../shell/connected"
import { closeTabs } from "../bench/close-tabs"
import { isShown } from "../bench/global-tabs"
import { tabsQuery } from "../bench/list-queries"
import { TabIcon, titleOf } from "../bench/look"
import { nextTab } from "../bench/next-tab"
import { canPreviewTab, canPreviewTask, TabPreview, TaskPreview } from "../bench/Preview"
import { recentOf } from "../bench/recent-tabs"
import { useOpenTask, useTaskActions } from "../bench/use-tasks"
import { isOnTheWay, type Point } from "./on-the-way"

/** Rows of each kind: of more than these the last one counts the rest. */
const MOST = 6
/** So long the pointer is on a row before its preview comes, so that going over several asks for nothing. */
const REST_MS = 150
const ICON = 20

/** The row that the pointer is on, and what there is to see of it. */
type Looked = { id: string; row: HTMLElement; preview: ReactNode }
/** Without one the pointer has left the row, which then asks for nothing any more. */
type Look = (looked?: Looked, pointer?: Point) => void

export type CardRowsProps = {
  session: Session
  place: Place
  /** The card is there, and not on its way out. */
  isOpen: boolean
  /** One of them was opened, so the card has done its work. */
  onGo: () => void
}

/**
 * What runs in the background of a session and what is beside it, in the two columns of its card. Each opens with a
 * press and ends with the button at its end, and shows what is in it while the pointer is on it.
 */
export function CardRows({ session, place, isOpen, onGo }: CardRowsProps) {
  const { data } = useQuery(tabsQuery(place, session.id))
  const [looked, setLooked] = useState<Looked>()
  const pane = useRef<HTMLDivElement>(null)
  /** Where the pointer was last on the row that is looked at. */
  const from = useRef<Point>({ x: 0, y: 0 })
  /** The row whose preview comes next. */
  const next = useRef<{ id: string; timer: ReturnType<typeof setTimeout> }>(undefined)
  const stay = () => {
    clearTimeout(next.current?.timer)
    next.current = undefined
  }
  useEffect(() => stay, [])

  const running = useOften(place, (view) => view.running) ?? []
  const sides = useOften(place, (view) => view.sides)
  const isOwn = (id: string) =>
    id === session.id || sides.some((side) => side.id === id && side.parentSessionId === session.id)
  const tasks = running.flatMap(({ sessionId, tasks }) =>
    isOwn(sessionId) ? tasks.map((task) => ({ sessionId, task })) : [],
  )
  // A blank one has nothing to say.
  const tabs = data?.filter((tab) => isShown(tab) && tab.kind !== "blank") ?? []
  const shownTasks = few(tasks)
  const shownTabs = few(tabs)
  const ids = [...shownTasks.map(({ sessionId, task }) => taskKey(sessionId, task)), ...shownTabs.map(({ id }) => id)]
  // What has ended or was closed has nothing beside it any more.
  const shown = looked?.preview && looked.row.isConnected && ids.includes(looked.id) ? looked : undefined

  const look: Look = (to, pointer) => {
    if (!to || !pointer) {
      stay()
      return
    }
    if (to.id === looked?.id) {
      from.current = pointer
      stay()
      return
    }
    // A row that it only crosses on its way to the preview does not take that away.
    const isPassing = shown && pane.current && isOnTheWay(from.current, pointer, pane.current.getBoundingClientRect())
    if (next.current?.id === to.id && !isPassing) return
    stay()
    const timer = setTimeout(() => {
      next.current = undefined
      from.current = pointer
      setLooked(to)
    }, REST_MS)
    next.current = { id: to.id, timer }
  }

  return (
    <>
      {tasks.length > 0 && (
        <Section part="tasks" name="Background tasks" more={tasks.length - shownTasks.length}>
          {shownTasks.map(({ sessionId, task }) => (
            <TaskRow
              key={taskKey(sessionId, task)}
              {...{ session, sessionId, place, task, look, onGo }}
              isLooked={shown?.id === taskKey(sessionId, task)}
            />
          ))}
        </Section>
      )}
      {tabs.length > 0 && (
        <Section part="tabs" name="Tabs" more={tabs.length - shownTabs.length}>
          {shownTabs.map((tab) => (
            <TabRow key={tab.id} {...{ session, place, tab, look, onGo }} isLooked={shown?.id === tab.id} />
          ))}
        </Section>
      )}
      <Tooltip open={isOpen && shown !== undefined}>
        <TooltipContent
          ref={pane}
          onPointerEnter={stay}
          data-card=""
          data-hover-card=""
          arrow={false}
          anchor={shown?.row}
          side="right"
          align="start"
          alignOffset={-8}
          // From the row to the edge of the card, and a little.
          sideOffset={16}
        >
          {/* One size for all of them: what comes late moves nothing. */}
          <div
            key={shown?.id}
            data-part="preview"
            className="relative h-60 w-90 overflow-hidden rounded-[inherit] text-left text-muted-foreground"
          >
            {shown?.preview}
          </div>
        </TooltipContent>
      </Tooltip>
    </>
  )
}

const few = <T,>(all: T[]): T[] => (all.length > MOST ? all.slice(0, MOST - 1) : all)
const taskKey = (sessionId: string, { id }: BackgroundTask) => `${sessionId} ${id}`

const Section = ({ part, name, more, children }: { part: string; name: string; more: number; children: ReactNode }) => (
  <div
    data-part={part}
    className="col-span-2 mt-3 grid grid-cols-subgrid items-center border-t border-border/60 pt-2 text-popover-foreground"
  >
    <span className="col-span-2 pb-0.5 text-[11px] text-muted-foreground">{name}</span>
    {children}
    {more > 0 && <span className="col-start-2 py-1 text-muted-foreground">{more} more</span>}
  </div>
)

type TaskRowProps = Pick<CardRowsProps, "session" | "place" | "onGo"> & {
  /** Its own chat, which may be one beside the session. */
  sessionId: string
  task: BackgroundTask
  look: Look
  isLooked: boolean
}

function TaskRow({ session, sessionId, place, task, look, isLooked, onGo }: TaskRowProps) {
  const navigator = useAppNavigator()
  const open = useOpenTask(sessionId)
  const { onStop } = useTaskActions(sessionId)
  const [isStopping, setStopping] = useState(false)
  const { title, since } = saidOf(task)
  const seconds = useSeconds(since)
  const { kind, workflow, port } = task
  const agent = useAnySession(sessionId)?.agent
  return (
    <Row
      icon={
        kind === "agent" && !workflow ? (
          // It fills its square, and a sticker does not.
          <AgentIcon agent={agent} size={ICON * 0.8} />
        ) : (
          <Sticker
            kind={workflow ? "workflow" : kind === "command" ? "terminal" : kind === "server" ? "globe" : "gear"}
            size={ICON}
            flat={false}
          />
        )
      }
      name={title}
      detail={seconds === undefined ? port && `:${port}` : spent(seconds)}
      isLooked={isLooked}
      onLook={(row, pointer) => {
        const preview = canPreviewTask(place, task) && <TaskPreview sessionId={sessionId} task={task} />
        look({ id: taskKey(sessionId, task), row, preview }, pointer)
      }}
      onLeave={() => look()}
      onOpen={() => {
        onGo()
        // A server opens beside its chat, and the rest over whatever page is there.
        if (kind === "server" || !open)
          navigator.to(session.onlyTabs ? sessionPages.bench : sessionPages.session, { sessionId: session.id })
        open?.(task.id)
      }}
      end={
        task.canStop && onStop
          ? {
              label: `Stop ${title}`,
              icon: <SquareIcon className="fill-current" />,
              busy: isStopping,
              onPress: () => {
                setStopping(true)
                void onStop(task.id).finally(() => setStopping(false))
              },
            }
          : undefined
      }
    />
  )
}

type TabRowProps = Pick<CardRowsProps, "session" | "place" | "onGo"> & { tab: BenchTab; look: Look; isLooked: boolean }

function TabRow({ session, place, tab, look, isLooked, onGo }: TabRowProps) {
  const navigator = useAppNavigator()
  const client = useQueryClient()
  const name = titleOf(session.id, tab)
  const sessionId = session.id
  const goTo = (id: string | undefined, replace = false) =>
    navigator.to(sessionPages.bench, { sessionId }, { ...(id !== undefined && { search: { tab: id } }), replace })

  const close = () => {
    if (!connected(place.node)) return
    const { queryKey } = tabsQuery(place, sessionId)
    const before = client.getQueryData(queryKey) ?? []
    client.setQueryData(
      queryKey,
      before.filter(({ id }) => id !== tab.id),
    )
    // Where it is the one in front on the page, another takes its place.
    const { stack, search } = navigator.getState()
    const front = new URLSearchParams(search).get("tab")
    const isInFront = front === tab.id && stack.some((page) => isBench(page) && page.params.sessionId === sessionId)
    if (isInFront) {
      const ids = before.filter(isShown).map(({ id }) => id)
      goTo(nextTab(ids, tab.id, [tab.id], recentOf(sessionId)), true)
    }
    closeTabs([{ place, sessionId, tabs: [tab] }], () => void client.invalidateQueries({ queryKey }))
  }

  return (
    <Row
      icon={<TabIcon sessionId={sessionId} tab={tab} size={ICON} />}
      name={name}
      isLooked={isLooked}
      onLook={(row, pointer) => {
        const preview = canPreviewTab(place, tab) && <TabPreview sessionId={sessionId} place={place} tab={tab} />
        look({ id: tab.id, row, preview }, pointer)
      }}
      onLeave={() => look()}
      onOpen={() => {
        onGo()
        place.node.keepTab(sessionId, tab.id)
        goTo(
          tab.id,
          navigator.getState().stack.some((page) => isBench(page) && page.params.sessionId === sessionId),
        )
      }}
      end={{ label: `Close ${name}`, icon: <XIcon />, onPress: close }}
    />
  )
}

type RowProps = {
  icon: ReactNode
  name: string
  detail?: ReactNode
  /** Its preview is beside the card. */
  isLooked: boolean
  /** The pointer is on it, or moves there. */
  onLook: (row: HTMLElement, pointer: Point) => void
  onLeave: () => void
  onOpen: () => void
  end: { label: string; icon: ReactNode; busy?: boolean; onPress: () => void } | undefined
}

/**
 * All of it opens the thing, but for the button at its end, which takes the place of the detail. Only for the pointer:
 * the keyboard never comes into the card, and has the same on the pages of the session.
 */
const Row = ({ icon, name, detail, isLooked, onLook, onLeave, onOpen, end }: RowProps) => (
  <div
    data-part="row"
    data-looked={isLooked || undefined}
    className="group/row relative col-span-2 -mx-1.5 grid h-7 grid-cols-subgrid items-center rounded-lg px-1.5 hover:bg-muted data-looked:bg-muted"
    onPointerMove={(event: PointerEvent<HTMLElement>) =>
      onLook(event.currentTarget, { x: event.clientX, y: event.clientY })
    }
    onPointerLeave={onLeave}
  >
    <span className="grid justify-self-center">{icon}</span>
    <span className="flex min-w-0 items-center gap-2">
      <button
        type="button"
        tabIndex={-1}
        className="min-w-0 flex-1 truncate text-left after:absolute after:inset-0"
        onClick={onOpen}
      >
        {name}
      </button>
      {/* It lies over the press of the row, and only its button takes one of its own. */}
      <span className="pointer-events-none relative -mr-1 grid h-6 min-w-6 flex-none items-center justify-items-end">
        {detail !== undefined && (
          <span
            className={`pr-1 text-muted-foreground tabular-nums ${end ? "group-hover/row:opacity-0" : ""} ${end?.busy ? "opacity-0" : ""}`}
          >
            {detail}
          </span>
        )}
        {end && (
          <Button
            variant="ghost"
            size="icon-xs"
            tabIndex={-1}
            aria-label={end.label}
            title={end.label}
            busy={end.busy ?? false}
            className={`pointer-events-auto absolute right-0 ${end.busy ? "" : "opacity-0 group-hover/row:opacity-100"}`}
            onClick={end.onPress}
          >
            {/* The button turns in its place meanwhile. */}
            {!end.busy && end.icon}
          </Button>
        )}
      </span>
    </span>
  </div>
)
