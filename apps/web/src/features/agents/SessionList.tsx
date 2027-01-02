import { useQueries } from "@tanstack/react-query"
import type { Pull, Session } from "@veynode/protocol"
import { Link, useMode, usePageShown, useOfStack } from "@veynode/navigation/react"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  motion,
  Reorder,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  Sticker,
  transitions,
  whenOf,
} from "@veynode/ui"
import { heightSample, VirtualList } from "@veynode/virtual-list"
import { useAtom } from "jotai"
import { ArchiveIcon, CheckIcon, ChevronDownIcon, EllipsisIcon, MousePointerClickIcon, PlusIcon } from "lucide-react"
import {
  type KeyboardEvent,
  memo,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  type Ref,
  type RefObject,
  type TouchEvent,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import { useOfNodes, usePlaces, useSessions } from "../../data/node"
import { isGone, isPlaceHeld, type Place, placeKey } from "../../data/nodes"
import { isSession, useAppNavigator } from "../../navigation"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { computerUsers } from "../../shell/computer-use"
import { FolderIcon } from "../../shell/FolderIcon"
import { later } from "../../shell/later"
import { NEW_CHAT_HERE, startIn } from "../../shell/new-chat"
import { stateOf } from "../../shell/reach"
import { RowMenu } from "../../shell/RowMenu"
import { UpdatePill } from "../../shell/UpdatePill"
import { useUpdateStep } from "../../shell/update-state"
import { useLift } from "../../shell/use-lift"
import { useSwipe } from "../../shell/use-swipe"
import { isIn, useDropZone } from "../bench/carry"
import { canTake } from "../bench/send-tab"
import { useSendTab } from "../bench/use-send-tab"
import { AnswerButton } from "./AnswerButton"
import { AllowComputerUse } from "./AllowComputerUse"
import { BusyFor } from "./BusyFor"
import { chatIconAtom } from "./chat-icon"
import { ON_COMPUTERS } from "./folder-name"
import { doingOf, type Folder, keyOf, type Mark, markIn, markOf, sourcesOf, underIn } from "./folders"
import { CHAT_ROW, FOLDER_CHATS, FOLDER_ROW, FOLDERS_GAP, ROW_ICON } from "./list-look"
import { byEnd, closedAtom, inOrder, movedTo, stepped, nested, orderAtom, reordered, unfoldedAtom } from "./order"
import { comingsOf, nameOf, PINNED, pinnedOf } from "./pins"
import { NAMES, SessionMenuItems } from "./SessionActions"
import { hasSticker, SessionIcon } from "./SessionIcon"
import { PullIcon } from "./PullIcon"
import { sameFolder } from "./same-folder"
import { pullsQuery } from "./queries"
import { SessionHoverCard, type SessionPreview } from "./SessionHoverCard"
import { useSessionLink } from "./session-link"
import { markWords, StatusMark } from "./StatusMark"
import { StartedToggle } from "./StartedToggle"
import { SwipeButtons } from "./SwipeButtons"
import { TitleField } from "./TitleField"
import { isArchived, isBusy, useArchiving } from "./use-archive"
import { useHold } from "./use-hold"
import { useHop } from "../../shell/use-hop"
import { setPinned, takesPins } from "./use-pin"

/** Out of sight, so nothing waits for it, and the list is there without it. */
const FirstTalk = later(
  async () => (await import("./FirstTalk").catch(() => ({ FirstTalk: () => null }))).FirstTalk,
  null,
)

/** A dropped row goes to its place in about 150ms, without swinging. */
const DROP = { bounceStiffness: 900, bounceDamping: 60 }

/** `inside`: something in it, so that it is there before this looks for what is around it. */
type ScrollerProps = { inside: RefObject<HTMLElement | null>; children: ReactNode; ref?: Ref<HTMLElement> }

/**
 * Tells Motion what the list is scrolled in: with `layoutScroll` a row that is dragged stays under the pointer meanwhile.
 * That is an element of the page, which is there before this code, so that no Motion is in the first script.
 */
const Scroller = motion.create(function Scroller({ inside, children, ref }: ScrollerProps) {
  useImperativeHandle(ref, () => inside.current!.closest<HTMLElement>('[data-slot="sidebar-content"]')!, [inside])
  return children
})

/** All chats of a folder are as high as one of these. */
const sampleOf = (isPlaced: boolean) =>
  heightSample(
    <SidebarMenuSubItem data-chat-row data-placed={isPlaced || undefined} className={CHAT_ROW} render={<div />}>
      <SidebarMenuSubButton render={<div />}>Sample</SidebarMenuSubButton>
    </SidebarMenuSubItem>,
  )
const samples = { chat: sampleOf(false), placed: sampleOf(true) }

/** The list of the folders, among those that can be put in order. The others are the chats of a folder, by its key. */
const FOLDERS = ""

const dayNow = () => new Date().toDateString()

/** What the rows do, each with the key of its list. It is one object for good, or every row would be drawn again. */
type Hands = {
  close: (key: string, closes: boolean) => void
  lift: (list: string) => void
  /** The order of the folders while one is dragged. */
  order: (ids: string[]) => void
  /** Which place of its list a chat is dragged over. */
  over: (list: string, id: string, place: number) => void
  drop: (list: string, keep: boolean) => void
  /** One place up (-1) or down. */
  step: (list: string, id: string, by: -1 | 1) => void
  /** Shows those that a chat began, or hides them. */
  unfold: (id: string) => void
  /** Says whether it is away now. */
  archive: (session: Session) => Promise<boolean>
}

/** What else is pinned, on a phone. */
type Pins = {
  /** Over the chats. */
  icons: ReactNode
  /** The button after the name. */
  onAdd: () => void
}

/**
 * The agents' sessions on all computers, by the folder they work in. The newest folder comes first, and in it the chat that
 * was done last, until the person drags them into another order. Those that are pinned are together before all folders.
 */
export function SessionList({ pins }: { pins?: Pins }) {
  // Under another page of a phone nobody sees it, and each row would be drawn, measured and moved for nothing.
  const isShown = usePageShown()
  const places = usePlaces()
  const sessions = useSessions(isShown)
  const wide = useMode() !== "stack"
  const open = useOfStack(({ stack }) => stack.find(isSession)?.params.sessionId)
  /** Only beside its page. On a phone all folders would be drawn again with each Back, just as the pages move. */
  const marked = wide ? open : undefined
  const linkTo = useSessionLink()
  const [order, setOrder] = useAtom(orderAtom)
  const [closed, setClosed] = useAtom(closedAtom)
  const [unfolded, setUnfolded] = useAtom(unfoldedAtom)
  /** The list a row is dragged in, and its order meanwhile. It is kept once, when the row is dropped. */
  const [drag, setDrag] = useState<{ list: string; ids: string[] }>()
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const isHeld = useHold(box)
  /** When each chat came, as it was when the hand came upon the list: until that goes they stay where they are. */
  const [held, setHeld] = useState<ReadonlyMap<string, number>>()

  // Not passive, and there before the touch: a row that is lifted or swiped must keep the list from scrolling.
  useEffect(() => {
    const el = box.current
    const touch = (e: globalThis.TouchEvent) =>
      el?.querySelector("[data-lifted], [data-swiping]") && e.cancelable && e.preventDefault()
    el?.addEventListener("touchmove", touch, { passive: false })
    return () => el?.removeEventListener("touchmove", touch)
  }, [])

  // A tab that is held over a chat goes there.
  const send = useSendTab()
  useDropZone("chat row", (held, at) => {
    const row = [...(box.current?.querySelectorAll<HTMLElement>("[data-session]") ?? [])].find((one) =>
      isIn(at, one.getBoundingClientRect()),
    )
    const to = row?.dataset.session
    if (!row || to === undefined) return undefined
    if (!canTake(held.sessionId, held.tab, to)) return null
    return {
      key: `chat ${to}`,
      look: "row",
      box: row.getBoundingClientRect(),
      leaves: true,
      land: () => send(held.sessionId, held.tab, to),
    }
  })

  const { sources, sourceOf, branches } = sourcesOf(sessions, places)
  const queries = useMemo(
    () => places.map((place, i) => pullsQuery(place, branches[i]!, wide)),
    [places, branches, wide],
  )
  const pulls = useQueries({
    queries,
    combine: (all) => Object.assign({}, ...all.map(({ data }) => data)) as Record<string, Pull>,
  })
  /** The computers that agents use, by the chat. */
  const used = useMemo(
    () =>
      new Map(
        places
          .toReversed()
          .flatMap((place) => computerUsers(place).map(({ sessionId }) => [sessionId, place] as const)),
      ),
    [places],
  )
  const hasIcons = pins?.icons !== undefined
  const { byKey, names, archived } = useMemo(() => {
    let archived = 0
    const byKey = new Map<
      string,
      Pick<Folder, "inside" | "under"> & { source: number | undefined; byId: Map<string, Session> }
    >()
    for (const session of sessions) {
      if (isArchived(session)) {
        archived++
        continue
      }
      const source = sourceOf.get(session.id)
      // It is gone, and the list is still the one from before it was covered.
      if (source === undefined) continue
      const key = keyOf(sources[source]!, session)
      let folder = byKey.get(key)
      if (!folder) {
        folder = { source, inside: [], under: new Map(), byId: new Map() }
        byKey.set(key, folder)
      }
      folder.inside.push(session)
      folder.byId.set(session.id, session)
    }
    const top: Session[] = []
    const pinnedById = new Map<string, Session>()
    const underTop = new Map<string, string>()
    for (const [key, folder] of byKey) {
      const under = underIn(folder.byId)
      const pinned = pinnedOf(folder.inside, under)
      if (!pinned.size) {
        folder.under = under
        continue
      }
      const inside: Session[] = []
      for (const session of folder.inside) {
        if (pinned.has(session.id)) {
          top.push(session)
          pinnedById.set(session.id, session)
          folder.byId.delete(session.id)
        } else inside.push(session)
      }
      for (const [id, by] of under) if (pinned.has(id) && pinned.has(by)) underTop.set(id, by)
      if (inside.length === 0) byKey.delete(key)
      else byKey.set(key, { ...folder, inside, under: new Map([...under].filter(([id]) => !pinned.has(id))) })
    }
    const names = [...byKey.keys()]
    if (top.length || hasIcons) byKey.set(PINNED, { source: undefined, inside: top, under: underTop, byId: pinnedById })
    return { byKey, names, archived }
  }, [sources, sourceOf, sessions, hasIcons])

  const { keys, folders, comings } = useMemo(() => {
    const dragged = (name: string) => (drag?.list === name ? drag.ids : undefined)
    const keys = inOrder(names, dragged(FOLDERS) ?? order.folders)
    // Only the start of a hold needs a snapshot across all folders.
    const comings = isHeld && !held ? new Map<string, number>() : undefined
    const folders = (byKey.has(PINNED) ? [PINNED, ...keys] : keys).map((key) => {
      const { source, inside, under, byId } = byKey.get(key)!
      const lifted = dragged(key)
      const came = lifted && !comings ? undefined : comingsOf(key, inside, under, isHeld ? held : undefined)
      if (comings && came && key !== PINNED) for (const [id, at] of came) comings.set(id, at)
      const ids = nested(lifted ? inOrder(byId, lifted) : byEnd(came!, order.chats[key]), under)
      const folder = { key, source, under, byId, inside: ids.map((id) => byId.get(id)!) }
      return { ...folder, started: childrenOf(folder) }
    })

    return { keys, folders, comings }
  }, [byKey, names, drag, order, held, isHeld])

  if (isHeld !== (held !== undefined)) setHeld(isHeld ? comings : undefined)

  const keep = (name: string, ids: string[]) => {
    if (name === FOLDERS) return setOrder({ ...order, folders: reordered(order.folders, ids) })
    // Of the chats and not of this device's clock: their computer may have another time.
    const { inside, under } = byKey.get(name) ?? { inside: [], under: new Map<string, string>() }
    let at = 0
    for (const time of comingsOf(name, inside, under).values()) at = Math.max(at, time)
    setOrder({ ...order, chats: { ...order.chats, [name]: { at, ids } } })
  }
  const expanded = useMemo(() => new Set(unfolded), [unfolded])
  const folded = useMemo(() => new Set(closed), [closed])
  // Only opening a child can make another row appear in a collapsed group.
  const child = open !== undefined && folders.some(({ under }) => under.has(open)) ? open : undefined
  const rows = useMemo(
    () =>
      folders.map((folder) => {
        const { inside, under } = folder
        const shown = under.size
          ? inside.filter(({ id }) => !under.has(id) || id === child || expanded.has(under.get(id)!))
          : inside
        return { folder, shown, ids: shown.map(({ id }) => id) }
      }),
    [folders, child, expanded],
  )
  const close = (key: string, closes: boolean) =>
    setClosed([...closed.filter((one) => one !== key), ...(closes ? [key] : [])])
  // Rows glide when their order changes, not when the page around them does. A lift measures them all again.
  const laidOut = useMemo(
    () => JSON.stringify([drag?.list, rows.map(({ folder, ids }) => [folder.key, ids])]),
    [drag?.list, rows],
  )
  // What came meanwhile is there at once when it is seen again: only what moves from then on glides.
  const [wasShown, setWasShown] = useState(isShown)
  useEffect(() => setWasShown(isShown), [isShown])
  const [layout, setLayout] = useState(laidOut)
  if (isShown && wasShown && layout !== laidOut) setLayout(laidOut)
  const idsIn = (name: string) =>
    name === FOLDERS ? keys : (rows.find(({ folder }) => folder.key === name)?.ids ?? [])
  const underOf = (name: string) => folders.find(({ key }) => key === name)?.under
  const unfold = (id: string) =>
    setUnfolded(
      unfolded.includes(id)
        ? unfolded.filter((one) => one !== id)
        : [...unfolded.filter((one) => sourceOf.has(one)), id],
    )
  const archive = useArchiving()
  const drawn = useRef({ idsIn, underOf, keep, unfold, archive, close })
  useLayoutEffect(() => {
    drawn.current = { idsIn, underOf, keep, unfold, archive, close }
  })
  const [hands] = useState((): Hands => ({
    close: (key, closes) => drawn.current.close(key, closes),
    lift: (name) => setDrag({ list: name, ids: drawn.current.idsIn(name) }),
    order: (ids) => setDrag({ list: FOLDERS, ids }),
    over: (name, id, place) => {
      const ids = drawn.current.idsIn(name)
      const now = movedTo(ids, id, place, drawn.current.underOf(name))
      if (now !== ids) setDrag({ list: name, ids: now })
    },
    drop: (name, kept) => {
      setDrag(undefined)
      if (kept) drawn.current.keep(name, drawn.current.idsIn(name))
    },
    step: (name, id, by) => {
      const ids = drawn.current.idsIn(name)
      const now = stepped(ids, id, by, drawn.current.underOf(name))
      if (now !== ids) drawn.current.keep(name, now)
    },
    unfold: (id) => drawn.current.unfold(id),
    archive: (session) => drawn.current.archive(session),
  }))
  // Asked with each word of a computer, as the times in the rows are.
  const today = useOfNodes(dayNow)
  const live = useMemo(() => {
    const placeOf = (id: string) => places[sourceOf.get(id)!]
    return folders.map((folder) => ({
      ...folder,
      place: folder.source === undefined ? undefined : places[folder.source],
      placeOf,
      today,
    }))
  }, [places, folders, sourceOf, today])
  const hasOwn = places.length > 1 && places.some(({ id }) => id === undefined)
  const showComputer = places.length > 1
  const lookupPreview = (id: string): SessionPreview | undefined => {
    for (const folder of live) {
      const session = folder.byId.get(id)
      if (session)
        return {
          session,
          place: folder.placeOf(id)!,
          showComputer,
          started: folder.started.get(id)?.length ?? 0,
          open: marked === id,
          pull: pulls[id],
        }
    }
  }

  return (
    <SidebarGroup ref={box}>
      <Scroller layoutScroll inside={list}>
        <SidebarMenu
          className={FOLDERS_GAP}
          render={<Reorder.Group ref={list} as="ul" axis="y" values={keys} onReorder={(ids) => hands.order(ids)} />}
        >
          {live.map((folder, index) => (
            <FolderGroup
              key={folder.key}
              folder={folder}
              shown={rows[index]!.shown}
              ids={rows[index]!.ids}
              unfolded={expanded}
              open={marked !== undefined && folder.byId.has(marked) ? marked : undefined}
              closed={folded.has(folder.key)}
              hasOthers={showComputer}
              list={list}
              layout={layout}
              hands={hands}
              linkTo={linkTo}
              used={used}
              pulls={pulls}
              hasOwn={hasOwn}
              icons={folder.key === PINNED ? pins?.icons : undefined}
              onAdd={folder.key === PINNED ? pins?.onAdd : undefined}
            />
          ))}
        </SidebarMenu>
        <ArchivedRow count={archived} />
        <FirstTalk />
      </Scroller>
      {wide && <SessionHoverCard lookup={lookupPreview} />}
    </SidebarGroup>
  )
}

/** The way to the chats that were put away, under all others. */
function ArchivedRow({ count }: { count: number }) {
  const navigator = useAppNavigator()
  if (count === 0) return null
  return (
    <button
      type="button"
      data-archived
      className={`${FOLDER_ROW} text-muted-foreground outline-hidden ring-sidebar-ring hover:bg-sidebar-hover focus-visible:ring-2`}
      onClick={() => navigator.openOverlay("archived")}
    >
      <span className={ROW_ICON} data-takes="archived">
        <ArchiveIcon className="size-4" />
      </span>
      <span className="flex-1 text-left">Archived</span>
      <span className="tabular-nums">{count}</span>
    </button>
  )
}

type FolderGroupProps = {
  folder: Folder & { started: Map<string, Session[]>; today: string }
  /** Those of its chats that have a row. */
  shown: Session[]
  ids: string[]
  /** The chats that show those they began. */
  unfolded: ReadonlySet<string>
  /** The session whose page is open. */
  open: string | undefined
  closed: boolean
  hasOthers: boolean
  list: RefObject<HTMLUListElement | null>
  /** Another one: the rows were laid out again. */
  layout: string
  hands: Hands
  linkTo: ReturnType<typeof useSessionLink>
  used: Map<string, Place>
  /** By the chat. */
  pulls: Record<string, Pull>
  /** One of several computers is the one this page is of. A gateway's page has none. */
  hasOwn: boolean
  icons: Pins["icons"]
  onAdd: Pins["onAdd"] | undefined
}

/** A folder and its chats. A press on its name folds them away, and by it the folder is dragged with them. */
const FolderGroup = memo(function FolderGroup(props: FolderGroupProps) {
  const { folder, layout, hands, closed, ids } = props
  const { place, placeOf, inside, under } = folder
  // Where all are on one computer, and none is the page's own, its name in each row would say nothing.
  const first = inside[0] && placeOf(inside[0].id)
  const saysWhere = !place && (props.hasOwn || inside.some(({ id }) => placeOf(id) !== first))
  const chats = useRef<HTMLDivElement>(null)
  // What can be seen under its name as it is pressed: it opens and closes over that, and not unseen below the screen.
  const [room, setRoom] = useState<number>()
  const lift = useLift({
    axis: "y",
    within: props.list,
    onLift: () => hands.lift(FOLDERS),
    onDrop: (keep) => hands.drop(FOLDERS, keep),
  })
  return (
    <SidebarMenuItem
      data-folder-card
      className={lift.up ? "rounded-lg bg-(--raised) shadow-lg" : undefined}
      // Those that are pinned stay at the top.
      render={
        place && (
          <Reorder.Item
            as="li"
            value={folder.key}
            layout="position"
            layoutDependency={layout}
            transition={transitions.settle}
            dragTransition={DROP}
            tabIndex={undefined}
            {...lift.item}
          />
        )
      }
    >
      <Collapsible
        open={!closed}
        onOpenChange={(opens, { event }) => {
          const name = (event.target as Element).closest("[data-folder]")
          if (name) setRoom(Math.max(0, Math.ceil(innerHeight - name.getBoundingClientRect().bottom)))
          hands.close(folder.key, !opens)
        }}
      >
        <FolderRow
          folder={folder}
          hasOthers={props.hasOthers}
          hides={closed ? { mark: markIn(folder, props.open), open: props.open !== undefined } : undefined}
          lift={lift}
          onAdd={props.onAdd}
        />
        {/* It cuts off what is over its edges, so there is room in it for the ring and the shadow of a row. */}
        <CollapsibleContent
          className="-mx-2 -mt-px -mb-1 max-md:my-0"
          style={room === undefined ? undefined : ({ "--glide-room": `${room}px` } as CSSProperties)}
        >
          <div data-part="chats" className={FOLDER_CHATS}>
            {props.icons}
            {/* Without a chat there is no line over them either. */}
            {(!props.icons || ids.length > 0) && (
              <SidebarMenuSub
                data-chat-rows
                render={
                  <Reorder.Group
                    ref={chats}
                    as="div"
                    axis="y"
                    values={ids}
                    // Said in `over` of the row.
                    onReorder={() => {}}
                  />
                }
              >
                <VirtualList
                  items={props.shown}
                  samples={samples}
                  height={(_chat, _width, by) => (saysWhere ? by.placed : by.chat)}
                >
                  {(session) => {
                    // Only the rows the list draws need presentation data, especially the formatted time.
                    const { id, updatedAt } = session
                    const at = placeOf(id)!
                    const open = props.open === id
                    return (
                      <SessionRow
                        session={session}
                        isUnder={under.has(id)}
                        {...startedIn(placeOf, folder.started.get(id), props.open)}
                        isUnfolded={props.unfolded.has(id)}
                        node={at.node}
                        online={at.view.status === "online"}
                        canPin={takesPins(at)}
                        isHeld={isPlaceHeld(at)}
                        isPlaced={saysWhere}
                        computer={saysWhere ? at : undefined}
                        open={open}
                        folder={folder.key}
                        uses={open ? undefined : props.used.get(id)}
                        when={updatedAt > 0 ? whenOf(updatedAt) : undefined}
                        pull={props.pulls[id]}
                        layout={layout}
                        count={ids.length}
                        list={chats}
                        hands={hands}
                        linkTo={props.linkTo}
                      />
                    )
                  }}
                </VirtualList>
              </SidebarMenuSub>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </SidebarMenuItem>
  )
}, sameFolder)

/** Index the children once for both the sidebar and its previews. */
function childrenOf({ inside, under }: Pick<Folder, "inside" | "under">) {
  const children = new Map<string, Session[]>()
  if (!under.size) return children
  for (const session of inside) {
    const parent = under.get(session.id)
    if (parent === undefined) continue
    const group = children.get(parent)
    if (group) group.push(session)
    else children.set(parent, [session])
  }
  return children
}

function startedIn(placeOf: Folder["placeOf"], inside: Session[] | undefined, open: string | undefined) {
  return { started: inside?.length ?? 0, startedMark: inside && markIn({ placeOf, inside }, open) }
}

/**
 * There can be hundreds, under the page on a phone too, and one has news each time its agent begins or ends: the others
 * are not drawn again for it. So what it gets stays the same object while nothing in it is another.
 */
const SessionRow = memo(function SessionRow(props: {
  session: Session
  /** It is one that the agent of another chat began. */
  isUnder: boolean
  /** How many it began itself, and what they do. */
  started: number
  startedMark: Mark | undefined
  isUnfolded: boolean
  node: Place["node"]
  online: boolean
  /** Its computer keeps which chats are pinned. */
  canPin: boolean
  /** It is, or was until just now and is tried again. */
  isHeld: boolean
  /** Nothing else says on which computer the chats of its folder are. */
  isPlaced: boolean
  /** The one it is on, then. */
  computer: Place | undefined
  open: boolean
  /** The computer that its agent uses, or has no permission for. */
  uses: Place | undefined
  /** Compact relative time since last update, shown at rest on desktop. */
  when: string | undefined
  /** Of its branch. */
  pull: Pull | undefined
  folder: string
  /** How many are in its list. */
  count: number
  list: RefObject<HTMLDivElement | null>
  layout: string
  hands: Hands
  linkTo: ReturnType<typeof useSessionLink>
}) {
  const { session, node, online, isHeld, open, uses, when, pull, folder, hands, linkTo } = props
  const phone = useMode() === "stack"
  const [chatIcon] = useAtom(chatIconAtom)
  // What it does now, nobody knows without the node. For a moment it stays, so that no row changes.
  const mark = isHeld ? markOf(session, open ? session.id : undefined) : undefined
  const asks = phone && mark === "waiting"
  // Only the person at that computer can give a permission.
  const isBlocked = uses?.isHere && computerUsers(uses).some((user) => user.isBlocked)
  const [renaming, setRenaming] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const isActiveState = mark === "running" || mark === "waiting"
  const canArchive = online && session.agent !== undefined && !isBusy(session)
  const canTick = !phone && canArchive && !renaming && !isBlocked
  const canMore = !phone && !canTick && !renaming && !isBlocked && !uses && !isActiveState
  const isMenuOpen = canMore && menuOpen
  const hasAction = canTick || canMore
  // Its status takes the place of the agent's mark, and leaves the end of the row to the time.
  const startsWithStatus = !phone && chatIcon === "Status" && session.agent !== undefined && !hasSticker(session)
  const showWhen = !phone && !renaming && !uses && (startsWithStatus || !isActiveState) && when !== undefined
  const lift = useLift({
    axis: "y",
    within: props.list,
    onLift: () => hands.lift(folder),
    onDrop: (keep) => hands.drop(folder, keep),
  })
  const pins = props.canPin && session.parentSessionId === undefined
  const swipe = useSwipe({
    buttons: phone ? Number(pins) + Number(canArchive) : 0,
    goesFull: canArchive,
    // It comes back when it is asked about first, or did not work.
    onFull: () => void hands.archive(session).then((isAway) => isAway || swipe.shut()),
  })
  const icon = useHop(online ? Number(session.status === "waiting") : undefined)
  // As a tab of the bench is moved, but up and down.
  const key = (e: KeyboardEvent) => {
    const by = ({ ArrowUp: -1, ArrowDown: 1 } as const)[e.key]
    if (!by || renaming || !e.shiftKey || !(e.ctrlKey || e.metaKey)) return
    e.preventDefault()
    hands.step(folder, session.id, by)
  }
  // All rows are as high. Motion moves it by one place at a time, and is left behind when the list scrolls under it.
  const over = (y: number) => {
    const { top, height } = props.list.current!.getBoundingClientRect()
    hands.over(folder, session.id, Math.floor((y - top) / (height / props.count)))
  }
  return (
    <RowMenu
      overlay="chat"
      param={session.id}
      onOpen={() => {
        const opens = lift.onMenu()
        if (opens && swipe.isOpen) swipe.shut()
        return opens
      }}
      row={
        <SidebarMenuSubItem
          {...lift.handle}
          onPointerDown={(e: PointerEvent<HTMLLIElement>) => {
            if (!swipe.isOpen) lift.handle.onPointerDown(e)
            swipe.handle.onPointerDown(e)
          }}
          onPointerMove={(e: PointerEvent<HTMLLIElement>) => {
            lift.handle.onPointerMove(e)
            swipe.handle.onPointerMove(e)
          }}
          onPointerUp={(e: PointerEvent<HTMLLIElement>) => {
            lift.handle.onPointerUp(e)
            swipe.handle.onPointerUp(e)
          }}
          onPointerCancel={() => {
            lift.handle.onPointerCancel()
            swipe.handle.onPointerCancel()
          }}
          onTouchStart={swipe.handle.onTouchStart}
          onTouchEnd={(e: TouchEvent<HTMLLIElement>) => {
            lift.handle.onTouchEnd(e)
            swipe.handle.onTouchEnd(e)
          }}
          data-swiped={swipe.isOut || undefined}
          data-chat-row
          data-placed={props.isPlaced || undefined}
          data-asks={asks || undefined}
          data-blocked={(isBlocked && !asks) || undefined}
          data-under={props.isUnder || undefined}
          data-started={props.started > 0 || undefined}
          data-action={hasAction || undefined}
          data-menu-open={isMenuOpen || undefined}
          className={CHAT_ROW}
          onKeyDown={key}
          render={
            <Reorder.Item
              as="div"
              value={session.id}
              layout="position"
              layoutDependency={props.layout}
              transition={transitions.settle}
              dragTransition={DROP}
              tabIndex={undefined}
              onDrag={(_, { point }) => over(point.y)}
              {...lift.item}
            />
          }
        />
      }
      items={<SessionMenuItems session={session} onRename={() => setRenaming(true)} />}
    >
      <SidebarMenuSubButton
        // What is too long is cut off by itself, and the icon may hop over the edge.
        className={`overflow-visible group-data-popup-open/menu-sub-item:bg-sidebar-hover has-[input]:bg-muted has-[input]:ring-2 has-[input]:ring-ring ${lift.up ? "scale-[1.03] bg-(--raised) shadow-lg" : ""}`}
        isActive={open}
        data-session={session.id}
        data-preview-session={!phone && !renaming ? session.id : undefined}
        // Or the browser drags the link itself.
        draggable={false}
        render={
          renaming ? (
            <div />
          ) : (
            <Link
              to={linkTo(session)}
              prepare={session.agent !== undefined}
              onPointerDown={() => void node.readAhead(session.id)}
            />
          )
        }
      >
        <span ref={icon} data-part="icon" className={`${ROW_ICON} max-md:*:size-6!`}>
          {startsWithStatus && !mark && pull ? (
            <PullIcon pull={pull} />
          ) : startsWithStatus ? (
            <StatusMark mark={mark} />
          ) : (
            <SessionIcon session={session} size={hasSticker(session) ? 20 : 16} flat={false} />
          )}
        </span>
        {renaming ? (
          <TitleField session={session} className="flex-1 bg-transparent!" onDone={() => setRenaming(false)} />
        ) : (
          <span data-part="title" className="min-w-0 flex-1 truncate">
            {session.title}
          </span>
        )}
        {phone ? (
          <Lines session={session} mark={mark} computer={props.computer} />
        ) : renaming ? null : uses ? (
          <MousePointerClickIcon
            data-part="uses"
            className="text-muted-foreground"
            aria-label={`Uses ${uses.isHere ? "this computer" : uses.name}`}
          />
        ) : showWhen ? (
          <span data-part="meta">
            {pull && !startsWithStatus && <PullIcon pull={pull} />}
            {mark === "done" && !startsWithStatus && (
              <span data-state-dot="done" role="img" aria-label={markWords.done} />
            )}
            <span data-part="when">{when}</span>
          </span>
        ) : startsWithStatus ? null : (
          <StatusMark mark={mark} />
        )}
      </SidebarMenuSubButton>
      {asks && (
        // A finger on it does not lift the row.
        <span data-part="answer" onPointerDown={(press) => press.stopPropagation()}>
          <AnswerButton session={session} to={linkTo(session)} isAway={!online} />
        </span>
      )}
      {isBlocked && uses && !asks && (
        <span data-part="allow" onPointerDown={(press) => press.stopPropagation()}>
          <AllowComputerUse place={uses} />
        </span>
      )}
      {canTick && (
        // Not a stop of the Tab key at each row: the menu has it too.
        <button
          type="button"
          data-part="tick"
          tabIndex={-1}
          title={NAMES.archive}
          aria-label={NAMES.archive}
          onPointerDown={(press) => press.stopPropagation()}
          // The next row comes under the pointer: a double click is for this one only.
          onClick={({ detail }) => detail < 2 && void hands.archive(session)}
        >
          <CheckIcon />
        </button>
      )}
      {canMore && (
        <DropdownMenu open={isMenuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenuTrigger
            data-part="more"
            tabIndex={-1}
            title="More"
            aria-label="More"
            onPointerDown={(press) => press.stopPropagation()}
          >
            <EllipsisIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {isMenuOpen && (
              <SessionMenuItems
                session={session}
                onRename={() => {
                  setMenuOpen(false)
                  setRenaming(true)
                }}
              />
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {props.started > 0 && (
        <StartedToggle
          count={props.started}
          // One spinner in a row is enough: beside its own it says how many there are.
          mark={
            props.startedMark === "running" && mark === "running" && (phone || !uses) ? undefined : props.startedMark
          }
          isOpen={props.isUnfolded}
          onPress={() => hands.unfold(session.id)}
        />
      )}
      {swipe.isOut && (
        <SwipeButtons
          isFull={swipe.isFull}
          pin={
            pins
              ? {
                  isPinned: session.pinnedAt !== undefined,
                  change: () => {
                    swipe.shut()
                    setPinned(node, session, session.pinnedAt === undefined)
                  },
                }
              : undefined
          }
          archive={
            canArchive
              ? () => {
                  swipe.shut()
                  void hands.archive(session)
                }
              : undefined
          }
        />
      )}
    </RowMenu>
  )
})

/** What the row of a phone says besides the title: when its agent said something last, or what it does. */
function Lines(props: { session: Session; mark: Mark | undefined; computer: Place | undefined }) {
  const { session, mark, computer } = props
  const { updatedAt, busySince, unseen } = session
  const hasFailed = session.failed && doingOf(session) === "idle"
  return (
    <>
      {mark !== "waiting" && (
        <span data-part="state" data-failed={hasFailed ? (unseen ? "unseen" : "seen") : undefined}>
          {hasFailed ? (
            "Failed"
          ) : (
            <>
              {mark === "running" && busySince !== undefined && <BusyFor since={busySince} />}
              {mark && <StatusMark mark={mark} />}
              {mark !== "running" && whenOf(updatedAt)}
            </>
          )}
        </span>
      )}
      {computer && (
        <span data-part="computer">
          <ComputerIcon place={computer} size={16} />
          <span className="truncate">{computer.name}</span>
        </span>
      )}
    </>
  )
}

function FolderRow(props: {
  hasOthers: boolean
  folder: Folder
  /** Its chats are folded away: what they do, and whether the page of one is open. */
  hides: { mark: Mark | undefined; open: boolean } | undefined
  lift: ReturnType<typeof useLift>
  onAdd: Pins["onAdd"] | undefined
}) {
  const { folder, hides, lift, onAdd } = props
  const { place } = folder
  // One that works in it. Where only Apps are pinned there is none.
  const session = folder.inside[0]
  const navigator = useAppNavigator()
  const { cwd = "", noFolder } = session ?? {}
  const { hasOthers } = props
  const updateStep = useUpdateStep(place)
  const waiting = folder.inside.filter(({ status }) => status === "waiting").length
  const icon = useHop(hides && (!place || place.view.status === "online") ? waiting : undefined)
  // A folder of the computer the person sits at goes without saying, as all do where there is only one.
  const elsewhere = hasOthers && place && !place.isHere ? place : undefined
  // Not while it is only being tried again, nor when an outdated/updating pill is shown instead.
  const gone = elsewhere && isGone(elsewhere) && !updateStep ? stateOf(elsewhere) : undefined
  const startsHere = place && !noFolder
  const openUpdate = place ? () => navigator.openOverlay("update-computer", { param: placeKey(place) }) : undefined
  const triggerBody = (
    <>
      <span ref={icon} data-part="icon" className={ROW_ICON}>
        {place ? (
          <span className="relative grid">
            {/* A phone makes what is in this larger, and the badge by less. */}
            <span className="grid max-md:*:size-10!">
              <FolderIcon place={place} path={noFolder ? undefined : cwd} size={24} />
            </span>
            {elsewhere && (
              <span
                className={`absolute -right-1 -bottom-1 grid max-md:*:size-5! drop-shadow-[0_0_1px_var(--paper)] ${gone ? "opacity-50" : ""}`}
              >
                <ComputerIcon place={elsewhere} size={16} />
              </span>
            )}
          </span>
        ) : (
          <span data-takes="pinned" className="grid max-md:*:size-10!">
            <Sticker kind="pin" size={24} />
          </span>
        )}
      </span>
      {/* Two lines in the height of one. */}
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span data-engraved className="truncate leading-4">
          {nameOf(folder)}
        </span>
        {elsewhere && (
          <span className="flex text-xs/[13px] font-normal text-muted-foreground max-md:text-sm/[18px]">
            <span className={`truncate ${gone ? "opacity-50" : ""}`}>{elsewhere.name}</span>
            {gone && <span className="flex-none whitespace-pre"> · {gone}</span>}
          </span>
        )}
      </span>
    </>
  )
  const trailing = (
    <>
      {place && updateStep && (
        <UpdatePill
          place={place}
          step={updateStep}
          size="xs"
          className="relative z-1"
          onPointerDown={(e) => e.stopPropagation()}
        />
      )}
      {hides && (
        <span className="pointer-events-none flex flex-none items-center">
          <StatusMark mark={hides.mark} />
        </span>
      )}
      {/* Where the button for a new chat lies: a button cannot be inside one. */}
      {(startsHere || onAdd) && <span data-part="room" className="pointer-events-none w-6 flex-none" />}
      <ChevronDownIcon
        data-chevron
        className="pointer-events-none size-4 flex-none text-muted-foreground max-md:size-4.5"
      />
    </>
  )
  const look = `${FOLDER_ROW} select-none ${hides?.open ? "bg-sidebar-active" : "hover:bg-sidebar-hover data-popup-open:bg-sidebar-hover"}`
  const triggerLook =
    "flex min-w-0 flex-1 items-center gap-2 max-md:gap-2.5 text-left outline-hidden after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:ring-2 focus-visible:after:ring-sidebar-ring"
  if (!place && onAdd)
    return (
      <div data-folder-row>
        <CollapsibleTrigger data-folder className={`${look} outline-hidden ring-sidebar-ring`}>
          {triggerBody}
          {trailing}
        </CollapsibleTrigger>
        <button type="button" data-part="new" title="Pin" aria-label="Pin" onClick={onAdd}>
          <PlusIcon />
        </button>
      </div>
    )
  if (!session || !place || noFolder)
    return (
      <div data-folder data-panel-open={hides === undefined || undefined} className={look} {...(place && lift.handle)}>
        <CollapsibleTrigger className={triggerLook}>{triggerBody}</CollapsibleTrigger>
        {trailing}
      </div>
    )
  return (
    <div data-folder-row>
      <RowMenu
        overlay="folder"
        param={session.id}
        onOpen={lift.onMenu}
        // Under the name it may be cut off.
        row={
          <div
            data-folder
            data-panel-open={hides === undefined || undefined}
            className={look}
            title={place.id === undefined ? cwd : `${cwd} · ${place.name}`}
            {...lift.handle}
          />
        }
        items={
          <>
            <DropdownMenuItem
              data-leads=""
              disabled={place.view.status !== "online"}
              onClick={() => startIn(navigator, place, cwd)}
            >
              {NEW_CHAT_HERE}
            </DropdownMenuItem>
            {updateStep && openUpdate && <DropdownMenuItem onClick={openUpdate}>Update {place.name}</DropdownMenuItem>}
            {hasOthers && (
              <DropdownMenuItem onClick={() => navigator.openOverlay("on-computers", { param: session.id })}>
                {ON_COMPUTERS}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => navigator.openOverlay("folder", { param: session.id })}>
              Change icon
            </DropdownMenuItem>
          </>
        }
      >
        <CollapsibleTrigger className={triggerLook}>{triggerBody}</CollapsibleTrigger>
        {trailing}
      </RowMenu>
      {/* Not a stop of the Tab key at each folder: the menu has it too. */}
      <button
        type="button"
        data-part="new"
        tabIndex={-1}
        title={NEW_CHAT_HERE}
        aria-label={NEW_CHAT_HERE}
        disabled={place.view.status !== "online"}
        onClick={() => startIn(navigator, place, cwd)}
      >
        <PlusIcon />
      </button>
    </div>
  )
}
