import { useMutation } from "@tanstack/react-query"
import { saidOf, spent, useSeconds } from "@veynode/chat"
import { Link } from "@veynode/navigation/react"
import type { BackgroundTask, BenchTab, Localhost } from "@veynode/protocol"
import {
  ActionsRow,
  Button,
  type CardPart,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
  partOf,
  ROW_STICKER,
  Sticker,
} from "@veynode/ui"
import { heightSample, VirtualList } from "@veynode/virtual-list"
import { type ReactNode, useState } from "react"

import { useLivePlaces } from "../../data/node"
import type { Place } from "../../data/nodes"
import { nodeMutation } from "../../data/queries"
import { sessionPages, useAppNavigator } from "../../navigation"
import { AgentIcon } from "../../shell/AgentIcon"
import { connected } from "../../shell/connected"
import { NotConnected } from "../../shell/NotConnected"
import { Empty, Page } from "../../shell/Page"
import { PageClock } from "../../shell/PageClock"
import { hasRunning, type RunningGroup, runningOn } from "../../shell/running"
import { useHere } from "../../shell/use-here"
import { SessionIcon } from "../agents/SessionIcon"
import { useSessionLink } from "../agents/session-link"
import { closeTabs } from "../bench/close-tabs"
import { TabIcon, titleOf } from "../bench/look"
import { paramOf } from "../bench/tab-menu"
import { useGlobalHref } from "../bench/global-tabs"
import { useTaskActions } from "../bench/use-tasks"

type Head = Pick<RunningGroup, "place" | "session" | "tabs"> & {
  /** Its computer, when there are several. */
  where: string | undefined
}
/** Of the list: the name of a group, or one thing in it, with what its row shows as fields. */
type Line = { id: string } & (
  | ({ kind: "head"; isFirst: boolean; chat: string } & Head)
  | { kind: "task"; part: CardPart; sessionId: string; task: BackgroundTask; chat: string; agent: string | undefined }
  | { kind: "page"; part: CardPart; here: Place; page: Localhost }
  | {
      kind: "tab"
      part: CardPart
      place: Place
      sessionId: string
      tab: BenchTab
      name: string
      /** It is one of a chat. */
      isInChat: boolean
    }
)

const linesOf = (groups: RunningGroup[], isNamed: boolean, here: Place | undefined): Line[] =>
  groups.flatMap(({ id, place, session, tasks, tabs, pages }, index): Line[] => {
    const count = tasks.length + pages.length + tabs.length
    const where = isNamed ? place.name : undefined
    return [
      { id: `head ${id}`, kind: "head", isFirst: index === 0, chat: id, place, session, tabs, where },
      ...tasks.map(({ sessionId, task }, i): Line => ({
        ...{ id: `task ${sessionId} ${task.id}`, kind: "task", part: partOf(i, count) },
        ...{ sessionId, task, chat: id, agent: session?.agent },
      })),
      ...pages.map((page, i): Line => ({
        ...{ id: `page ${page.id}`, kind: "page", part: partOf(tasks.length + i, count) },
        ...{ here: here!, page },
      })),
      ...tabs.map(({ sessionId, tab }, i): Line => ({
        ...{ id: `tab ${sessionId} ${tab.id}`, kind: "tab", part: partOf(tasks.length + pages.length + i, count) },
        ...{ place, sessionId, tab, name: titleOf(sessionId, tab), isInChat: session !== undefined },
      })),
    ]
  })

/** What agents do in the background and the tabs that are open, on all computers, by the chat they are beside. */
export function RunningPage() {
  const places = useLivePlaces()
  const here = useHere(places.some(({ view }) => view.localhosts.length > 0))
  const groups = runningOn(places, here)
  if (!hasRunning(places)) {
    const online = places.some(({ view }) => view.status === "online")
    return (
      <Page>
        {online ? (
          <Empty title="Update Veynode on your computer to see what runs there" sticker="laptop" main />
        ) : (
          <NotConnected main />
        )}
      </Page>
    )
  }
  return (
    <Page>
      {groups.length === 0 ? (
        <Empty title="Nothing is running" detail="What agents do in the background is here" sticker="hourglass" main />
      ) : (
        <div className="mx-auto w-full max-w-3xl px-4 pt-5 pb-[calc(2rem+var(--stack-inset-bottom,0px))]">
          <PageClock>
            <Lines lines={linesOf(groups, places.length > 1, here)} />
          </PageClock>
        </div>
      )}
    </Page>
  )
}

function Lines({ lines }: { lines: Line[] }) {
  // Here and not in the rows, which leave the page with their state.
  const [stopping, setStopping] = useState<ReadonlySet<string>>(new Set())
  return (
    <VirtualList
      items={lines.map((line) => ({ ...line, isStopping: stopping.has(line.id) }))}
      samples={samples}
      height={(line, _width, by) => (line.kind !== "head" ? by.row : line.isFirst ? by.first : by.head)}
    >
      {(line) =>
        line.kind === "head" ? (
          <GroupHead {...line} />
        ) : line.kind === "task" ? (
          <TaskRow
            {...line}
            onStopping={(is) =>
              setStopping((all) => new Set(is ? [...all, line.id] : [...all].filter((id) => id !== line.id)))
            }
          />
        ) : line.kind === "page" ? (
          <PageRow {...line} />
        ) : (
          <TabRow {...line} />
        )
      }
    </VirtualList>
  )
}

const HeadLine = ({ isFirst, children }: { isFirst: boolean; children?: ReactNode }) => (
  <div className={isFirst ? "" : "pt-6"}>
    <div className="mb-1.5 flex h-8 items-center gap-2 px-3 text-sm max-md:h-10 max-md:text-base">{children}</div>
  </div>
)

function GroupHead({ isFirst, chat, place, session, tabs, where }: Head & { isFirst: boolean; chat: string }) {
  const linkTo = useSessionLink()
  const globalHref = useGlobalHref()
  const name = session ? session.title || "New chat" : "Tabs"
  const about = [where, session?.archivedAt !== undefined && "Archived"].filter(Boolean).join(" · ")
  return (
    <HeadLine isFirst={isFirst}>
      <Link
        to={session ? linkTo(chat) : globalHref()}
        className="flex min-w-0 items-center gap-2 font-medium hover:underline"
      >
        {session ? <SessionIcon session={session} size={18} /> : <Sticker kind="tabs" size={20} />}
        <span className="truncate">{name}</span>
      </Link>
      {about && <span className="flex-none text-xs text-muted-foreground max-md:text-sm">{about}</span>}
      {tabs.length > 1 && (
        <Button
          variant="ghost"
          size="sm"
          className="-mr-1 ml-auto flex-none text-muted-foreground"
          onClick={() => close(place, tabs)}
        >
          Close all tabs
        </Button>
      )}
    </HeadLine>
  )
}

function TabRow({ part, place, sessionId, tab, name, isInChat }: Extract<Line, { kind: "tab" }>) {
  const navigator = useAppNavigator()
  const globalHref = useGlobalHref()
  return (
    <Row
      part={part}
      icon={<TabIcon sessionId={sessionId} tab={tab} size={ROW_STICKER} />}
      name={name}
      detail={kindOf(tab, name)}
      to={
        isInChat
          ? navigator.href(sessionPages.bench, { sessionId }, { tab: tab.id })
          : globalHref(paramOf(sessionId, tab.id))
      }
      onGo={() => place.node.keepTab(sessionId, tab.id)}
    >
      <Button variant="ghost" size="sm" aria-label={`Close ${name}`} onClick={() => close(place, [{ sessionId, tab }])}>
        Close
      </Button>
    </Row>
  )
}

/** A page of another computer that is open in the browser here. */
function PageRow({ part, here, page }: Extract<Line, { kind: "page" }>) {
  const { mutate, isPending } = useMutation(nodeMutation("localhost/close", here.node))
  const { host } = new URL(page.url)
  return (
    <Row
      part={part}
      icon={<Sticker kind="globe" size="row" />}
      name={host}
      detail="Open in your browser"
      to={page.url}
      isOutside
    >
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Stop ${host}`}
        busy={isPending}
        onClick={() => mutate({ id: page.id })}
      >
        Stop
      </Button>
    </Row>
  )
}

type TaskRowProps = Extract<Line, { kind: "task" }> & { isStopping: boolean; onStopping: (is: boolean) => void }

function TaskRow({ part, sessionId, task, chat, agent, isStopping, onStopping }: TaskRowProps) {
  const linkTo = useSessionLink()
  const { onStop } = useTaskActions(sessionId)
  const { title, line, since } = saidOf(task)
  const seconds = useSeconds(since)
  const { kind, workflow } = task
  return (
    <Row
      part={part}
      icon={
        kind === "agent" && !workflow ? (
          <AgentIcon agent={agent} size="row" />
        ) : (
          <Sticker
            kind={workflow ? "workflow" : kind === "command" ? "terminal" : kind === "server" ? "globe" : "gear"}
            size="row"
          />
        )
      }
      name={title}
      detail={[...line, ...(seconds === undefined ? [] : [spent(seconds)])].join(" · ")}
      to={linkTo(chat)}
    >
      {task.canStop && onStop && (
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Stop ${title}`}
          busy={isStopping}
          onClick={() => {
            onStopping(true)
            void onStop(task.id).finally(() => onStopping(false))
          }}
        >
          Stop
        </Button>
      )}
    </Row>
  )
}

type RowProps = {
  part: CardPart
  icon: ReactNode
  name: string
  detail: string
  to: string
  /** It is no page of the app. */
  isOutside?: boolean
  onGo?: () => void
  children: ReactNode
}

/** All of it leads to the thing, but for the button at its end. */
const Row = ({ part, icon, name, detail, to, isOutside, onGo, children }: RowProps) => (
  <ActionsRow part={part}>
    <div role="listitem" className="relative">
      <Item size="sm">
        <ItemMedia variant="icon">{icon}</ItemMedia>
        <ItemContent className="min-w-0">
          <ItemTitle>
            {isOutside ? (
              <a href={to} target="_blank" rel="noreferrer" title={name} className="after:absolute after:inset-0">
                {name}
              </a>
            ) : (
              <Link to={to} title={name} className="after:absolute after:inset-0" onClick={onGo}>
                {name}
              </Link>
            )}
          </ItemTitle>
          {detail && <ItemDescription>{detail}</ItemDescription>}
        </ItemContent>
        <ItemActions className="relative -mr-2 flex-none">{children}</ItemActions>
      </Item>
    </div>
  </ActionsRow>
)

/** All rows, and all names of groups, are as high as these. */
const samples = {
  first: heightSample(<HeadLine isFirst />),
  head: heightSample(<HeadLine isFirst={false} />),
  row: heightSample(
    <Row part="middle" icon={<Sticker kind="gear" size="row" />} name="Sample" detail="Sample" to="/">
      <Button size="sm">Close</Button>
    </Row>,
  ),
}

const KINDS: Record<BenchTab["kind"], string> = {
  blank: "Tab",
  details: "Details",
  plan: "Plan",
  subagent: "Subagent",
  file: "File",
  disk: "Files",
  files: "Files",
  desktop: "Desktop",
  screen: "Desktop",
  web: "Browser",
  own: "App",
  app: "App",
  chat: "Side chat",
  terminal: "Terminal",
}

/** What it is, and of a page where that is: only what its name does not say already. */
const kindOf = (tab: BenchTab, name: string): string =>
  [KINDS[tab.kind], tab.kind === "web" && URL.canParse(tab.url) && new URL(tab.url).host]
    .filter((word) => word && word !== name)
    .join(" · ")

/** What would end with its tab can be taken back for a minute. */
function close(place: Place, tabs: RunningGroup["tabs"]): void {
  if (!connected(place.node)) return
  const sessions = [...new Set(tabs.map(({ sessionId }) => sessionId))]
  closeTabs(
    sessions.map((sessionId) => ({
      place,
      sessionId,
      tabs: tabs.filter((one) => one.sessionId === sessionId).map(({ tab }) => tab),
    })),
  )
}
