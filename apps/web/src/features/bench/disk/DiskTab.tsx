import { useMutation, useQuery } from "@tanstack/react-query"
import { BROWSES_SINCE, PREVIEWS_SINCE, type DiskEntry, type Session, isArchive } from "@veynode/protocol"
import {
  Button,
  copyText,
  ContextMenu,
  ContextMenuTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuSwitchItem,
  DropdownMenuTrigger,
  Spinner,
} from "@veynode/ui"
import { useMode, usePage } from "@veynode/navigation/react"
import { useAtom, useSetAtom } from "jotai"
import {
  ArrowUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Columns2Icon,
  Columns3Icon,
  EllipsisIcon,
  FolderInputIcon,
  FolderPlusIcon,
  GalleryThumbnailsIcon,
  LayoutGridIcon,
  ListIcon,
  DownloadIcon,
  PencilIcon,
  SearchIcon,
  Trash2Icon,
  Undo2Icon,
} from "lucide-react"
import {
  Fragment,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  use,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import { Disconnected } from "../../../data/link"
import { useNodes, usePlace, usePlaceAt } from "../../../data/node"
import { type Place, placeKey } from "../../../data/nodes"
import { nodeMutation } from "../../../data/queries"
import { useAppNavigator } from "../../../navigation"
import { ComputerIcon } from "../../../shell/ComputerIcon"
import { KeptFolder } from "../KeptFolder"
import { NotConnected } from "../../../shell/NotConnected"
import { Empty } from "../../../shell/Page"
import { useOpenTabThere } from "../../../shell/server-sign-in"
import { tell } from "../../../shell/tell"
import { useOneStop } from "../../../shell/use-one-stop"
import { isMac, written } from "../../../shell/shortcuts"
import { BesideContext } from "../beside"
import type { Tab } from "../look"
import { paramOf } from "../tab-menu"
import { usePoint } from "../pointed"
import { useEditors } from "../editors"
import { useOpenTab } from "../use-tabs"
import { useTalk } from "../use-talk"
import { useGit } from "../use-git"
import { useIgnored } from "./ignored"
import { marksAt } from "./marks"
import { wasScrolled } from "../left"
import { useFollowed } from "../queries"
import { type Over, pullBand, startsBand, sweepOver } from "./band"
import {
  type Chosen,
  choose,
  isToShow,
  listOf,
  NOTHING,
  selectionOf,
  step,
  stepRow,
  stillThere,
  useChosen,
} from "./chosen"
import { Crumbs } from "./Crumbs"
import { diskParam } from "./dialogs"
import { wantedName, type Written } from "./NameField"
import { canDownload, download } from "./download"
import { appsQuery, canActOn, compress, extract, openWith, setFavorite } from "./file-actions"
import { askMenu, dropsAt, hold, isHolding, returnsAt, type Target } from "./held"
import { ComputerMenu, type Folder, HeldDrops, type Opens, Places } from "./Places"
import { DiskColumns } from "./Columns"
import { DiskGallery } from "./Gallery"
import { DiskIcons } from "./Icons"
import { type Hands, idOf, type ViewHandle } from "./Item"
import { DiskRows, RowsHead } from "./Rows"
import { DiskTabContext } from "./OpenPicture"
import { Look, lookingAtom } from "./Look"
import { canBrowse, canSeeTrash, placesQuery, showNow, trashQuery, useShowsNow } from "./queries"
import { openedAtom, openedKey, useLayout, useShown } from "./shown"
import { useTrail } from "./trail"
import {
  cannotUndo,
  copiedAtom,
  give,
  MOST_TABS,
  moveTo,
  newFolder,
  placeOf,
  redoLast,
  rename as renameIt,
  putBack,
  toTrash,
  undoLast,
  usePut,
} from "./transfer"
import { useOpenFiles } from "./use-open-files"
import {
  isInTrash,
  childOf,
  freeAmong,
  type Held,
  homeOf,
  nameOf,
  orderBy,
  phoneViewOf,
  parentOf,
  type Row,
  type Sort,
  SORT_NAMES,
  SORTS,
  type Spot,
  thingsOf,
  topsOf,
  typedOf,
  type View,
  VIEWS,
  wayTo,
  weightOf,
} from "./where"
import "./disk.css"

/** By the numbers that the Finder has for them too. */
const LOOKS: Record<View, { name: string; icon: ReactNode; key: string }> = {
  icons: { name: "Icons", icon: <LayoutGridIcon />, key: "1" },
  list: { name: "List", icon: <ListIcon />, key: "2" },
  columns: { name: "Columns", icon: <Columns3Icon />, key: "3" },
  gallery: { name: "Gallery", icon: <GalleryThumbnailsIcon />, key: "4" },
}
/** With Control, Option and Command, and the number that the Finder has for each. */
const SORT_KEYS: Partial<Record<string, Sort>> = { Digit1: "name", Digit2: "kind", Digit5: "changed", Digit6: "size" }
/** A folder with all that is in it is opened in place so far, or some would never end. */
const MOST_UNFOLDED = 100
const IN_ORDER = VIEWS.toSorted((a, b) => Number(LOOKS[a].key) - Number(LOOKS[b].key))

/** The folder of the chat that the tab is beside, if it is beside one. */
const projectOf = (session: Session, own: Place): Folder | undefined =>
  own.view.global?.session.id === session.id ? undefined : { place: own, path: session.cwd }

/** A folder of any of the person's computers, and beside it what else they may want to go to or drop on. */
export function DiskTab({ session, tab }: { session: Session; tab: Tab<"disk"> }) {
  useShowsNow()
  const own = usePlace(session.id)
  const other = usePlaceAt(tab.of)
  const going = useMutation(nodeMutation("bench/go", own.node))
  // At once, though its computer keeps it.
  const { path, of } = going.isPending ? going.variables : tab
  const early = usePlaceAt(of)
  const place = of === undefined || of === own.device ? own : (early ?? other)
  const { mutate } = going
  const go = ({ place: to, path: folder }: Folder) =>
    mutate({
      sessionId: session.id,
      tabId: tab.id,
      path: folder,
      ...(to !== own && to.device !== undefined && { of: to.device }),
    })
  const openTab = useOpenTab(session.id)
  const nextTo = use(BesideContext)
  // If this tab is gone by then, it is a tab like any other.
  const besides = useMutation({ mutationFn: useOpenTabThere() })
  const folderIn = ({ place: to, path }: Folder) => ({
    kind: "disk" as const,
    path,
    ...(to !== own && to.device !== undefined && { of: to.device }),
  })
  const openFolder: Opens = {
    inTab: (folder) => openTab(folderIn(folder)),
    beside:
      nextTo &&
      ((folder) =>
        besides.mutate({ sessionId: session.id, ...folderIn(folder) }, { onSuccess: (id) => nextTo.put(id) })),
  }
  const key = paramOf(session.id, tab.id)
  const [, chooseIn] = useChosen(key, "")
  const trail = useTrail(key, place && { on: placeKey(place), path }, (to) => {
    const there = placeOf(to.on)
    if (!there) return
    // Back from a folder that is in there, it is chosen.
    if (place && to.on === placeKey(place) && parentOf(path) === to.path) {
      const name = nameOf(path)
      chooseIn({ names: [name], last: name, from: name, isSought: true }, `${to.on} ${to.path}`)
    }
    go({ place: there, path: to.path })
  })
  const phone = useMode() === "stack"
  return (
    <div
      ref={(element) => returnsAt(element, trail.keep)}
      data-slot="disk"
      data-returns=""
      data-floats={phone ? "" : undefined}
    >
      <Places
        tab={key}
        at={place && { on: placeKey(place), path }}
        project={projectOf(session, own)}
        onGo={go}
        opens={openFolder}
      />
      <div data-part="folder">
        <HeldDrops />
        {place ? (
          <DiskTabContext value={key}>
            <FolderOf
              key={placeKey(place)}
              session={session}
              tab={key}
              own={own}
              place={place}
              path={path}
              trail={trail}
              onGo={go}
              opens={openFolder}
            />
          </DiskTabContext>
        ) : (
          <Empty title="This computer is not in your account any more" sticker="monitor" state="gone">
            <Button variant="outline" onClick={() => go({ place: own, path: session.cwd })}>
              Go to {own.name}
            </Button>
          </Empty>
        )}
      </div>
    </div>
  )
}

type FolderProps = {
  session: Session
  /** Its key. */
  tab: string
  own: Place
  place: Place
  path: string
  trail: ReturnType<typeof useTrail>
  onGo: (to: Folder) => void
  opens: Opens
}

function FolderOf({ session, tab, own, place, path, trail, onGo, opens }: FolderProps) {
  const phone = useMode() === "stack"
  const navigator = useAppNavigator()
  const on = placeKey(place)
  const { editors, on: editorOn, openIn: openInEditor } = useEditors(place)
  const here: Spot = { on, path }
  const [{ view: wanted, order, showsHidden, foldersFirst }, setLayout] = useLayout(tab)
  // As it looks now it stays, whatever is chosen in other tabs.
  useEffect(() => setLayout({}), [setLayout])
  // There is no room for more columns there, and what is large is a page of its own.
  const view = phone ? phoneViewOf(wanted) : wanted
  const setOpened = useSetAtom(openedAtom)
  const [copied, setCopied] = useAtom(copiedAtom)
  const { data, error, entries, names } = useShown(place, path)
  const [kept, setChosen] = useChosen(tab, `${on} ${path}`)
  const besides = use(BesideContext)
  const point = usePoint()
  const looks = useMutation({ mutationFn: useOpenTabThere(), onError: tell })
  const looksIn = place === own && own.view.protocol >= PREVIEWS_SINCE && !phone ? own : undefined
  const fileTabs = () =>
    looksIn?.node.session(session.id).state.bench.tabs.flatMap((one) => (one.kind === "file" ? [one] : [])) ?? []
  /** Next to the files is one of them: then the others are looked at there too, and nothing moves for it. */
  const isLooked = () => fileTabs().some((one) => besides?.has(one.id))
  /** Next to the files, where there is room. `keeps`: its tab is not for the next one that is only looked at. */
  const showFile = (path: string, keeps: boolean) => {
    const file = { kind: "file", path, chosen: true } as const
    if (!looksIn) return openFile(file)
    // In place of the files it is only seen once it is opened. Opened once more it is to stay.
    if (!besides) {
      const isAgain = fileTabs().some((one) => one.preview && one.path === path)
      return openFile({ ...file, ...(!isAgain && { preview: true }) })
    }
    point(session.id, path)
    looks.mutate(
      { sessionId: session.id, ...file, ...(!keeps && { preview: true }) },
      {
        onSuccess: (id) => {
          if (box.current?.contains(document.activeElement)) keysGoOn = { tab, until: Date.now() + SPLITS_MS }
          besides.put(id, true)
        },
      },
    )
  }
  const available = useMemo(() => new Set(names), [names])
  const chosen = useMemo(() => (data ? stillThere(kept, available) : kept), [data, kept, available])
  const {
    selected,
    items: pickedEntries,
    only,
    several,
    allFiles,
    weight,
  } = useMemo(() => selectionOf(entries, chosen.names), [entries, chosen.names])
  const paths = useMemo(() => topsOf(chosen.names).map((name) => childOf(path, name)), [chosen.names, path])
  // Those of another chat are not known here, and Tabs is no chat.
  const project = projectOf(session, own)
  const isBeside = place === own && project !== undefined
  const git = useGit(session.id, isBeside)
  const marks = useMemo(() => marksAt(git, session.cwd), [git, session.cwd])
  const column = view === "columns" ? chosen.last : undefined
  const seen = useMemo(() => {
    if (!isBeside) return []
    const folders = view === "columns" ? wayTo(path, homeOf(place), place.name).map((one) => one.path) : [path]
    for (const { name, folder, isOpen } of entries) {
      if (folder && (isOpen || name === column)) folders.push(childOf(path, name))
    }
    return folders
  }, [isBeside, view, path, place, entries, column])
  const ignored = useIgnored(session, seen)
  const keptAs = (folder: string) => listOf(tab, on, folder)
  const list = useRef<ViewHandle>(null)
  const box = useRef<HTMLDivElement>(null)
  const put = usePut()
  // A file of another computer is a tab there, among those of no chat.
  const openFile = useOpenTab(place === own ? session.id : (place.view.global?.session.id ?? ""))
  const typed = useRef({ text: "", at: 0 })
  const { data: places } = useQuery({ ...placesQuery(place), ...useFollowed() })
  /** The folder shown is the Trash, or in it: there things are put back and deleted, not made. */
  const inTrash = isInTrash(path)
  const trashed = useQuery({ ...trashQuery(place), ...(!inTrash && { enabled: false }) })
  // Where each was from is asked again as the folder changes.
  const askAgain = useEffectEvent(() => void (inTrash && trashed.refetch()))
  useEffect(() => askAgain(), [data?.version])
  /** What gets another name where it stands. `to`: it has it, and the list will say so in a moment. */
  const [named, setNaming] = useState<{ in: string; name: string; to?: string }>()
  /** Not in another folder, where one may be called the same. */
  const naming = named?.in === path ? named : undefined
  if (named?.to !== undefined && (!naming || (data && !names.includes(named.name)))) setNaming(undefined)
  const writing: Written = useRef(undefined)
  const canName = !phone && view !== "gallery"
  /** One that was just made is not in the list yet. */
  const awaited = naming && naming.to === undefined && names.includes(naming.name) ? naming.name : undefined
  const showNamed = useEffectEvent(() => awaited !== undefined && list.current?.scrollTo(awaited))
  useEffect(() => void showNamed(), [awaited])
  /** Entered with the arrow: there its first one is chosen, as in the Finder. */
  const enters = useRef<string>(undefined)
  const chooseFirst = useEffectEvent(() => {
    if (enters.current !== path || !data) return
    enters.current = undefined
    if (names[0] !== undefined) setChosen({ names: [names[0]], last: names[0], from: names[0] })
  })
  useEffect(() => void chooseFirst(), [path, names])

  /** The keys go on in the next folder. */
  const keepsKeys = useRef(false)
  useEffect(() => {
    if (!keepsKeys.current) return
    keepsKeys.current = false
    const until = Date.now() + DIALOG_GOES_MS
    let timer: ReturnType<typeof setTimeout> | undefined
    const look = () => {
      // Not from where the person writes by now. A dialog that led here may still be there.
      if (document.activeElement === document.body) box.current?.focus({ preventScroll: true })
      else if (Date.now() < until) timer = setTimeout(look, 50)
    }
    look()
    return () => clearTimeout(timer)
  }, [path, view])
  useEffect(() => {
    if (keysGoOn?.tab === tab && Date.now() < keysGoOn.until) box.current?.focus({ preventScroll: true })
    keysGoOn = undefined
  }, [tab])
  /** What a mouse presses around the files leaves the keys with them, as in the Finder. */
  const keepKeys = (e: MouseEvent) => {
    if (
      !(e.target as Element).closest(
        ":is([data-part=trail], [data-part=views], [data-part=rows]) button, [data-part=all]",
      )
    )
      return
    e.preventDefault()
    box.current?.focus({ preventScroll: true })
    keepsKeys.current = true
  }
  // What is chosen is to be seen in another view too.
  const showChosen = useEffectEvent(() => chosen.last !== undefined && list.current?.scrollTo(chosen.last))
  const lastView = useRef<View>(undefined)
  const viewChanged = useEffectEvent(() => {
    const opens = lastView.current === undefined
    if (lastView.current === view) return
    lastView.current = view
    // A tab that is in front again, or in another layout, opens where it was left.
    if (!opens || view === "gallery" || !wasScrolled(keptAs(path))) showChosen()
  })
  useEffect(() => viewChanged(), [view])
  const showSought = useEffectEvent(() => isToShow(kept, names) && showChosen())
  useEffect(() => void showSought(), [kept, names])

  const enter = (folder: string) => onGo({ place, path: folder })
  /** Chooses in any folder that is seen, which is then the one the tab is at. */
  const pick = (folder: string, to: Chosen) => {
    setChosen(to, `${on} ${folder}`)
    if (folder !== path) enter(folder)
  }
  /** To the folder this one is in, where it is chosen then. */
  const leave = () => {
    const up = parentOf(path)
    const name = nameOf(path)
    if (up !== undefined) pick(up, { names: [name], last: name, from: name, isSought: true })
  }
  const openEntry = (folder: string, { name, folder: isFolder }: DiskEntry, byTouch = false) => {
    if (isFolder) enter(childOf(folder, name))
    // There a tab is a page of its own, and back from it would be no folder.
    else if (phone) dialog("disk-look", { on, path: childOf(folder, name) })
    // The first press of two has shown it, if there was one to look at. A finger only presses once.
    else showFile(childOf(folder, name), !byTouch && isLooked())
  }
  const open = (name: string) => {
    const entry = entries.find((one) => one.name === name)
    if (entry) openEntry(path, entry)
  }
  // Beside a chat are only files of its own computer.
  const openMany = useOpenFiles(place !== own || own.view.global?.session.id === session.id ? undefined : session.id)
  const openChosen = () => {
    if (paths.length < 2) return chosen.last !== undefined && open(chosen.last)
    if (paths.length > MOST_TABS) return tell(new Error(`Only ${MOST_TABS} open at once`))
    const folders = new Set(pickedEntries.flatMap(({ name, folder }) => (folder ? [childOf(path, name)] : [])))
    void openMany({ held: { from: on, paths }, folders: paths.filter((one) => folders.has(one)) })
  }
  /** With all folders in them, or closes all of these. */
  const unfoldAll = async (names: string[], to: boolean) => {
    const tops = names.map((name) => childOf(path, name))
    const found: string[] = []
    try {
      for (let next = to ? tops : []; next.length > 0 && found.length < MOST_UNFOLDED;) {
        const now = next.slice(0, MOST_UNFOLDED - found.length)
        found.push(...now)
        // oxlint-disable-next-line no-await-in-loop
        const listed = await Promise.all(now.map((one) => place.node.request("disk/list", { path: one })))
        next = listed.flatMap((one) =>
          (one?.entries ?? []).flatMap(({ name, folder, hidden }) =>
            folder && (showsHidden || !hidden) ? [childOf(one!.path, name)] : [],
          ),
        )
      }
    } catch (error) {
      return tell(error as Error)
    }
    setOpened((all) => {
      if (to) return new Set([...all, ...found.map((one) => openedKey(tab, on, one))])
      const isIn = (key: string) =>
        tops.some((one) => key === openedKey(tab, on, one) || key.startsWith(openedKey(tab, on, childOf(one, ""))))
      return new Set([...all].filter((key) => !isIn(key)))
    })
  }
  const unfold = (names: string[], to?: boolean) =>
    setOpened((all) => {
      const next = new Set(all)
      for (const name of names) {
        const key = openedKey(tab, on, childOf(path, name))
        if (to ?? !next.has(key)) next.add(key)
        else next.delete(key)
      }
      return next
    })
  const openFolderTab = (folder: string) => opens.inTab({ place, path: folder })
  const dialog = (
    id:
      | "disk-folder"
      | "disk-rename"
      | "disk-move"
      | "disk-send"
      | "disk-find"
      | "disk-look"
      | "disk-view"
      | "disk-more"
      | "disk-about"
      | "disk-several"
      | "disk-go",
    about: Spot = here,
  ) => navigator.openOverlay(id, { param: diskParam(tab, about) })
  const { active } = usePage()
  const [looking, setLooking] = useAtom(lookingAtom)
  const isLooking = looking?.tab === tab && !looking.leaves
  // Of several that are chosen it goes through these, and they stay so.
  const [among, goAmong] = useState<string>()
  const lookedAt = several.length === 0 ? chosen.last : (several.find((name) => name === among) ?? several[0])
  const looked = active && !phone ? entries.find(({ name }) => name === lookedAt) : undefined
  const stepLook = (by: number) => {
    if (several.length > 0) goAmong(step({ names: [], last: lookedAt }, several, by, "only").last)
    else change(step(chosen, names, by, "only"))
  }
  /** Where the keys went last. */
  const [walked, setWalked] = useState<{ name: string }>()
  /** When the space bar opened it: held down, it is only a glance. */
  const pressed = useRef<number>(undefined)
  const endLook = () => setLooking(isLooking ? { tab, leaves: true } : undefined)
  const look = () => (isLooking ? endLook() : looked && setLooking({ tab }))
  const lift = (e: KeyboardEvent) => {
    if (e.key !== " " || pressed.current === undefined) return
    if (Date.now() - pressed.current > GLANCE_MS && isLooking) endLook()
    pressed.current = undefined
  }
  // Nothing is chosen any more, or the tab is not seen.
  const hasNoLook = looking?.tab === tab && (!active || phone || (data !== undefined && !looked))
  useEffect(() => {
    if (hasNoLook) setLooking(undefined)
  }, [hasNoLook, setLooking])
  useEffect(() => () => setLooking((now) => (now?.tab === tab ? undefined : now)), [tab, setLooking])
  const noteLook = useEffectEvent(() => {
    if (isLooking) lookLeft = { tab, name: lookedAt, at: Date.now() }
  })
  useEffect(() => () => noteLook(), [])
  /** It was open as the layout became the phone's: there it goes on as a dialog. */
  const goesOn = useRef(phone && (isLooking || hasJustLooked(tab)))
  const lookOn = useEffectEvent(() => {
    if (!goesOn.current || !active || !data) return
    goesOn.current = false
    const wanted = lookLeft?.tab === tab ? lookLeft.name : lookedAt
    lookLeft = undefined
    const entry = entries.find(({ name }) => name === wanted)
    if (entry && !entry.folder) dialog("disk-look", { on, path: childOf(path, entry.name) })
  })
  useEffect(() => lookOn(), [active, data])
  useEffect(() => {
    const timer = setTimeout(() => (goesOn.current = false), TURNS_MS)
    return () => clearTimeout(timer)
  }, [])
  const showAbout = () =>
    paths.length > 1 ? dialog("disk-several") : dialog("disk-about", { on, path: paths[0] ?? path })
  const copy = (cuts?: true) => paths.length > 0 && setCopied({ from: on, paths, ...(cuts && { cuts }) })
  /** What has just come here is chosen, if the person has not gone on to something else meanwhile. */
  const chosenNow = useRef(kept)
  useEffect(() => void (chosenNow.current = kept), [kept])
  const bring = async (held: Held) => {
    const made = await put(held, here)
    const come = made.filter((one) => parentOf(one) === path).map(nameOf)
    if (come.length > 0 && chosenNow.current === kept) change({ names: come, last: come.at(-1), from: come[0] })
  }
  const paste = (asked?: boolean) => {
    if (!copied) return
    const moves = asked ?? copied.cuts === true
    void bring({ from: copied.from, paths: copied.paths, [moves ? "moves" : "copies"]: true })
    if (copied.cuts) setCopied(undefined)
  }
  /** Each beside the first one, which may be in a folder that is opened in place. */
  const twice = async () => {
    const made: string[] = []
    const byParent = new Map<string, string[]>()
    for (const one of paths) {
      const folder = parentOf(one)
      if (folder === undefined) continue
      const group = byParent.get(folder)
      if (group) group.push(one)
      else byParent.set(folder, [one])
    }
    for (const [folder, those] of byParent) {
      // oxlint-disable-next-line no-await-in-loop
      made.push(...(await put({ from: on, paths: those, copies: true }, { on, path: folder })))
    }
    const come = made.map((one) => one.slice(childOf(path, "").length))
    if (come.length > 0 && chosenNow.current === kept) change({ names: come, last: come.at(-1), from: come[0] })
  }
  const trash = () => {
    if (paths.length > 0 && !inTrash) void toTrash(place, paths).catch(tell)
  }
  /** Those of the chosen that the system knows the way back of: all of them, or none. */
  const returnable = useMemo(() => {
    if (!trashed.data || !paths.length) return []
    if (paths.length === 1)
      return paths.flatMap(
        (one) => trashed.data?.items.find((item) => item.at === one && item.from !== undefined) ?? [],
      )
    const known = new Map<string, (typeof trashed.data.items)[number]>()
    for (const item of trashed.data.items) {
      if (item.from !== undefined && !known.has(item.at)) known.set(item.at, item)
    }
    return paths.flatMap((one) => known.get(one) ?? [])
  }, [paths, trashed.data])
  const canReturn = paths.length > 0 && returnable.length === paths.length
  const giveBack = () =>
    void putBack(place, returnable)
      .then(() => trashed.refetch())
      .catch(tell)
  const emptyTrash = () => navigator.openOverlay("disk-trash", { param: on })
  const send = () => dialog("disk-send")
  const talk = useTalk()
  const addToChat = () => {
    give({ from: on, paths }, session.id)
    talk.show()
  }
  const rename = () => {
    const [name] = chosen.names
    if (name === undefined || chosen.names.length > 1) return
    if (canName) setNaming({ in: path, name })
    else dialog("disk-rename", { on, path: childOf(path, name) })
  }
  const chooseOne = (name: string) => setChosen({ names: [name], last: name, from: name })
  /** The field is gone without a word: a small iPad was turned, or another device took the tab to another folder. */
  const keepWritten = useEffectEvent((isGone: boolean) => {
    if (!named || (!isGone && named.in === path)) return
    const { of, to } = writing.current ?? {}
    writing.current = undefined
    const wanted = of === named.name && named.to === undefined ? wantedName(of, to) : undefined
    if (wanted !== undefined) void renameIt(place, childOf(named.in, named.name), wanted, () => {}).catch(tell)
    if (!isGone) setNaming(undefined)
  })
  useLayoutEffect(() => keepWritten(false), [path])
  useLayoutEffect(() => () => keepWritten(true), [])
  const callIt = async (to: string | undefined) => {
    writing.current = undefined
    box.current?.focus({ preventScroll: true })
    if (to === undefined || !naming) return setNaming(undefined)
    const { name } = naming
    const before = name.slice(0, name.lastIndexOf("/") + 1)
    setNaming({ in: path, name, to })
    try {
      await renameIt(place, childOf(path, name), to, (at) => {
        const now = before + nameOf(at)
        setChosen({ names: [now], last: now, from: now, isSought: true })
      })
    } catch (error) {
      setNaming(undefined)
      tell(error as Error)
    }
  }
  /** `into`: what is chosen goes into it at once. */
  const makeFolder = async (into?: true) => {
    if (!data || data.isKept) return
    if (!canName) return dialog("disk-folder")
    const name = freeAmong(
      data.entries.map((one) => one.name),
      "untitled folder",
    )
    try {
      await newFolder(place, path, name)
      if (into) {
        // It gets another name in a moment, where nothing would find them to bring them back. And before they are in it:
        // if not all of them get there, the folder would take the others along to the Trash.
        cannotUndo()
        await moveTo(place, paths, { on, path: childOf(path, name) }, undefined)
      }
      await showNow(place, [childOf(path, name), ...(into ? paths : [])])
      chooseOne(name)
      setNaming({ in: path, name })
    } catch (error) {
      tell(error as Error)
    }
  }
  const canSave = canDownload(useNodes().places)
  const save = () => void download(place, paths)
  const copyPaths = () => void copyText((paths.length > 0 ? paths : [path]).join("\n"))
  // The other views show it themselves, and what is only in the cloud would come from there.
  const canLookAt = ({ folder, away }: DiskEntry) =>
    !folder && !away && (view === "list" || view === "icons") && isLooked()
  const showWalked = useEffectEvent(() => {
    const [name] = chosen.names
    const entry = chosen.names.length === 1 && name === walked?.name && entries.find((one) => one.name === name)
    if (entry && !isLooking && canLookAt(entry)) showFile(childOf(path, entry.name), false)
  })
  useEffect(() => {
    if (!walked) return
    const timer = setTimeout(() => showWalked(), RESTS_MS)
    return () => clearTimeout(timer)
  }, [walked])
  /** As the keys do. */
  const walk = (to: Chosen) => {
    change(to)
    setWalked(to.last === undefined ? undefined : { name: to.last })
  }
  const change = (to: Chosen) => {
    setChosen(to)
    if (to.last !== undefined) list.current?.scrollTo(to.last)
  }

  const chooseAll = () => setChosen({ names, last: names.at(-1), from: names[0] })
  const hasAll = chosen.names.length >= names.length

  const land = (held: Held, target: Target) => {
    if ("chat" in target) give(held, target.chat)
    else void put(held, target.spot)
  }
  /** `there`: what is chosen in that folder. */
  const take = (folder: string, all: DiskEntry[], there: Chosen, entry: DiskEntry) => () => {
    const isOne = there.names.includes(entry.name)
    // In another column it stays as it is: the row that is held would go.
    if (!isOne && folder === path)
      setChosen(
        choose(
          there,
          all.map(({ name }) => name),
          entry.name,
          "only",
        ),
      )
    const held = isOne ? there.names : [entry.name]
    const folders = new Set(all.flatMap(({ name, folder: isFolder }) => (isFolder ? [childOf(folder, name)] : [])))
    const paths = topsOf(held).map((name) => childOf(folder, name))
    return { held: { from: on, paths }, folders: paths.filter((path) => folders.has(path)), tab }
  }
  /** For a drag that chooses what it goes over in a folder. */
  const overOf = (folder: string, all: DiskEntry[], there: Chosen): Over => ({
    all: all.map(({ name }) => name),
    // In a column before the last one that is only the way.
    before: folder === path ? there : NOTHING,
    across: view === "icons" ? (list.current?.across ?? 1) : 1,
    areaOf: () =>
      view === "columns"
        ? box.current?.querySelector<HTMLElement>(`[data-scrolls][data-in="${CSS.escape(folder)}"]`)
        : box.current,
    onBegin: () => folder !== path && pick(folder, NOTHING),
    onChoose: (to) => setChosen(to, `${on} ${folder}`),
  })
  const handsOf = (folder: string, all: DiskEntry[], there: Chosen): Hands => ({
    label: folder === path ? tab : `${tab} ${folder}`,
    keptAs: keptAs(folder),
    folder: { on, path: folder },
    chosen: there,
    selected: there === chosen ? selected : new Set(there.names),
    marks,
    ignored,
    // In a column before the last one what is chosen is only the way.
    isPicking: folder === path && (phone || there.names.length > 0),
    isStrip: view === "gallery",
    onChoose: (name, how) => {
      const entry = all.find((one) => one.name === name)
      const at = childOf(folder, name)
      // Once more on one that is there is for its name.
      const isAgain = there.names.length === 1 && there.last === name && fileTabs().some((one) => one.path === at)
      if (how === "only" && entry && !isAgain && canLookAt(entry)) showFile(at, false)
      pick(
        folder,
        choose(
          there,
          all.map((one) => one.name),
          name,
          // Icons have no row that one could go through.
          view === "icons" && how === "through" ? "too" : how,
        ),
      )
    },
    onOpen: (name, isBeside, byTouch) => {
      const entry = all.find((one) => one.name === name)
      if (isBeside && entry?.folder) openFolderTab(childOf(folder, name))
      else if (entry) openEntry(folder, entry, byTouch)
    },
    ...(folder === path && {
      naming,
      ...(canName && { onRename: (name: string) => setNaming({ in: path, name }) }),
      ...(view === "list" &&
        !phone && {
          onUnfold: (name: string, isDeep: boolean) => {
            if (!isDeep) return unfold([name])
            void unfoldAll([name], !all.some((one: Row) => one.name === name && one.isOpen))
          },
        }),
    }),
    written: writing,
    onName: (to) => void callIt(to),
    onHold: phone
      ? undefined
      : (e: PointerEvent<HTMLElement>, entry) => {
          // What is empty in a row or around an icon is no file. In the gallery there is only the strip.
          if (view === "gallery" || !startsBand(e)) hold(e, take(folder, all, there, entry), land, askMenu)
        },
    onBand:
      phone || view === "gallery"
        ? undefined
        : (e: PointerEvent<HTMLElement>) => {
            if (all.length > 0 && startsBand(e)) pullBand(e, overOf(folder, all, there))
          },
    onSweep: (e, name) => sweepOver(e, name, overOf(folder, all, there)),
  })

  const press = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing || isHolding()) return
    const isCommand = e.metaKey || e.ctrlKey
    // An arrow ends a name that is typed: a space after it is none of it.
    if (e.key.startsWith("Arrow")) typed.current.at = 0
    const how = e.shiftKey ? "through" : "only"
    const letter = e.key.toLowerCase()
    // Text of what is shown of a file.
    if (isCommand && letter === "c" && String(window.getSelection())) return
    const isGrid = view === "icons"
    const go = (by: number) => walk(step(chosen, names, by, how))
    const goRow = (by: 1 | -1) => (isGrid ? walk(stepRow(chosen, names, by, list.current?.across ?? 1, how)) : go(by))
    /** With the key for shortcuts. */
    const command = (): unknown => {
      // Those with Control and Command are only on a Mac.
      const isBoth = e.metaKey && e.ctrlKey
      if (isBoth && e.key === "ArrowUp") {
        const up = parentOf(path)
        return up !== undefined && openFolderTab(up)
      }
      if (isBoth && letter === "o") {
        const folders = entries.filter(({ name, folder }) => folder && selected.has(name))
        return folders.slice(0, MOST_TABS).forEach(({ name }) => openFolderTab(childOf(path, name)))
      }
      if (isBoth && letter === "n") return paths.length > 0 && void makeFolder(true)
      const by = isBoth && e.altKey ? SORT_KEYS[e.code] : undefined
      if (by) return setLayout({ order: orderBy(order, by) })
      if (e.key === "ArrowUp") return leave()
      if (e.key === "ArrowDown" || letter === "o") return openChosen()
      if (e.key === "Backspace") return trash()
      const seen = IN_ORDER.find((one) => LOOKS[one].key === e.key)
      if (seen) return setLayout({ view: seen })
      if (e.key === "[") return trail.back?.()
      if (e.key === "]") return trail.forward?.()
      // On a Mac Alt makes another letter of it.
      if (e.code === "KeyV" && (copied || e.altKey)) return paste(e.altKey || undefined)
      if (letter === "z" && !e.altKey) return e.shiftKey ? redoLast() : undoLast()
      if (letter === "y" && !isMac()) return redoLast()
      if (e.code === "KeyA" && e.altKey) return setChosen(NOTHING)
      if (e.code === "KeyC" && e.altKey) return copyPaths()
      if (letter === "n" && e.shiftKey) return void makeFolder()
      if (letter === "g" && e.shiftKey) return dialog("disk-go")
      if (letter === "h" && e.shiftKey) return places && enter(places.home)
      const wanted = letter === "d" && e.shiftKey ? "Desktop" : e.code === "KeyL" && e.altKey ? "Downloads" : undefined
      if (wanted !== undefined) {
        const to = places?.places.find(({ name }) => name === wanted)
        return to && enter(to.path)
      }
      if (e.altKey || e.shiftKey) return false
      if (letter === "y") return look()
      if (letter === "a") return chooseAll()
      if (letter === "c") return copy()
      if (letter === "x" && !isMac()) return copy(true)
      if (letter === "d") return void twice()
      if (letter === "i") return showAbout()
      if (letter === "f") return dialog("disk-find")
      return false
    }
    const act = (): unknown => {
      // Held down too long, it is not to be done again and again.
      const mayRepeat = e.key.startsWith("Arrow") || (isCommand && (letter === "z" || letter === "y"))
      if (e.repeat && !mayRepeat && (isCommand || e.key === "Enter" || e.key === "Delete")) return
      if (isCommand) return command()
      if (isLooking) {
        if (e.key === "Escape") return endLook()
        const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
        if (by !== undefined && several.length > 0) return stepLook(by)
      }
      if (e.key === "ArrowDown") return goRow(1)
      if (e.key === "ArrowUp") return goRow(-1)
      if (e.key === "ArrowRight" && view === "columns") {
        const into = entries.find(({ name }) => name === chosen.last)
        if (!into?.folder) return
        enters.current = childOf(path, into.name)
        return enter(enters.current)
      }
      if (e.key === "ArrowRight" && view === "list") {
        const folders = entries.flatMap(({ name, folder }) => (folder && selected.has(name) ? [name] : []))
        return e.altKey ? void unfoldAll(folders, true) : unfold(folders, true)
      }
      if (e.key === "ArrowLeft" && view === "list") {
        const isOpen = entries.flatMap((one) => (one.isOpen && selected.has(one.name) ? [one.name] : []))
        if (isOpen.length > 0) return e.altKey ? void unfoldAll(isOpen, false) : unfold(isOpen, false)
        const up = chosen.last?.lastIndexOf("/") ?? -1
        return up > 0 && walk(choose(chosen, names, chosen.last!.slice(0, up), "only"))
      }
      if (e.key === "ArrowLeft" && view === "columns") return leave()
      if (e.key === "ArrowRight" && view !== "list") return go(1)
      if (e.key === "ArrowLeft" && view !== "list") return go(-1)
      // On a Mac these only scroll, and the browser does that where it is not one column of several.
      const column = view === "columns" && isMac() && box.current?.querySelector("[data-front]")
      const far = { Home: -Infinity, End: Infinity, PageUp: -0.9, PageDown: 0.9 }[e.key]
      if (column && far !== undefined) {
        const { scrollHeight, clientHeight } = column
        const by = Number.isFinite(far) ? far * clientHeight : Math.sign(far) * scrollHeight
        return column.scrollBy({ top: by })
      }
      if (e.key === "Home" && !isMac()) return go(-names.length)
      if (e.key === "End" && !isMac()) return go(names.length)
      if (e.key === " " && Date.now() - typed.current.at > TYPING_MS) {
        if (e.repeat) return
        if (!isLooking) pressed.current = Date.now()
        return look()
      }
      // As in the Finder, and elsewhere as in the Explorer.
      if (e.key === "Enter") return isMac() ? rename() : openChosen()
      if (e.key === "Escape" && chosen.names.length > 0) return setChosen(NOTHING)
      if (e.key === "F2") return rename()
      if (e.key === "Delete") return trash()
      if (e.altKey || e.key.length !== 1) return false
      const now = Date.now()
      const text = (now - typed.current.at < TYPING_MS ? typed.current.text : "") + letter
      typed.current = { text, at: now }
      const found = typedOf(names, text)
      return found !== undefined && walk(choose(chosen, names, found, "only"))
    }
    keepsKeys.current = true
    // What is false here was only not possible now: the browser would do something else with it.
    if (act() === false && !isOurs(e)) keepsKeys.current = false
    else e.preventDefault()
  }

  /** What can be done with what is chosen, or with the folder itself. */
  const [about, setAbout] = useState<"chosen" | "folder">("folder")
  const canAct = canActOn(place) && !inTrash
  const onlyFile = only && !only.folder ? childOf(path, only.name) : undefined
  const apps = useQuery({
    ...appsQuery(place, onlyFile ?? ""),
    ...(!(canAct && !phone && about === "chosen" && onlyFile !== undefined) && { enabled: false }),
  }).data
  const isFavorite = (folder: string) => place.view.config.favorites.includes(folder)
  const favoriteItem = (folder: string): Item => ({
    label: isFavorite(folder) ? "Remove from Favorites" : "Add to Favorites",
    onChoose: () => setFavorite(place, folder, !isFavorite(folder)),
  })
  /** The new one is chosen, if it is here and the person has not gone on to something else. */
  const chooseMade = async (making: Promise<string | undefined>) => {
    const made = await making
    if (made === undefined || parentOf(made) !== path || chosenNow.current !== kept) return
    const name = nameOf(made)
    change({ names: [name], last: name, from: name })
  }
  // Only what is in one folder goes into one archive.
  const canCompress = canAct && paths.length > 0 && new Set(paths.map((one) => parentOf(one))).size === 1
  const compressChosen = () => void chooseMade(compress(place, paths))
  const archive = canAct && onlyFile !== undefined && isArchive(only!.name) ? onlyFile : undefined
  const extractChosen = () => void chooseMade(extract(place, archive!))
  const items: (Item | "line")[] =
    about === "folder"
      ? [
          ...(inTrash
            ? [{ label: "Empty Trash…", destructive: true, onChoose: emptyTrash }]
            : [{ names: true as const, label: "New folder", keys: "Shift+Main+N", onChoose: makeFolder }]),
          "line",
          { label: "Get info", keys: "Main+I", onChoose: showAbout },
          { label: "Copy path", keys: "Alt+Main+C", onChoose: copyPaths },
          ...(canAct ? [favoriteItem(path)] : []),
          ...(copied && !inTrash
            ? [
                "line" as const,
                { label: `Paste ${thingsOf(copied.paths)}`, keys: "Main+V", onChoose: () => paste() },
                // From another computer they are only copied.
                ...(copied.cuts || copied.from !== on
                  ? []
                  : [{ label: "Move here", keys: "Alt+Main+V", onChoose: () => paste(true) }]),
              ]
            : []),
        ]
      : [
          { label: "Open", keys: "Main+↓", onChoose: openChosen },
          ...(canAct && !phone && onlyFile !== undefined
            ? [
                {
                  label: `Open with${editorOn}`,
                  sub: [
                    ...(apps?.some((app) => app.isDefault)
                      ? []
                      : [{ label: "Default app", onChoose: () => openWith(place, onlyFile) }]),
                    ...(apps ?? []).map((app) => ({
                      label: app.isDefault ? `${app.name} (default)` : app.name,
                      onChoose: () => openWith(place, onlyFile, app.id),
                    })),
                  ],
                },
              ]
            : []),
          ...(only?.folder
            ? [
                { label: "Open in a new tab", onChoose: () => openFolderTab(childOf(path, only.name)) },
                ...(opens.beside
                  ? [
                      {
                        label: "Open beside",
                        onChoose: () => opens.beside?.({ place, path: childOf(path, only.name) }),
                      },
                    ]
                  : []),
              ]
            : []),
          // One of them, as the menu is long: the file's own tab has them all.
          ...(only && editors[0]
            ? [
                {
                  label: `Open in ${editors[0].name}${editorOn}`,
                  onChoose: () => openInEditor(editors[0]!.id, childOf(path, only.name)),
                },
              ]
            : []),
          "line",
          ...(canName && paths.length > 1
            ? [
                {
                  names: true as const,
                  label: `New folder with selection (${paths.length} items)`,
                  ...(isMac() && { keys: "Ctrl+Main+N" }),
                  onChoose: () => makeFolder(true),
                },
                "line" as const,
              ]
            : []),
          ...(canReturn ? [{ label: "Put back", onChoose: giveBack }] : []),
          ...(inTrash ? [] : [{ label: "Move to Trash", keys: "Main+⌫", destructive: true, onChoose: trash }]),
          "line",
          { label: "Get info", keys: "Main+I", onChoose: showAbout },
          ...(only
            ? [{ names: true as const, label: "Rename", keys: isMac() ? "↩\uFE0E" : "F2", onChoose: rename }]
            : []),
          { label: "Duplicate", keys: "Main+D", onChoose: twice },
          { label: "Quick look", keys: "Space", onChoose: look },
          ...(canCompress
            ? [
                {
                  label: paths.length === 1 ? "Compress" : `Compress ${paths.length} items`,
                  onChoose: compressChosen,
                },
              ]
            : []),
          ...(archive !== undefined ? [{ label: "Extract", onChoose: extractChosen }] : []),
          ...(canAct && only?.folder ? [favoriteItem(childOf(path, only.name))] : []),
          "line",
          { label: "Copy", keys: "Main+C", onChoose: copy },
          { label: paths.length === 1 ? "Copy path" : "Copy paths", keys: "Alt+Main+C", onChoose: copyPaths },
          "line",
          { label: "Send to…", onChoose: send },
          ...(canSave ? [{ label: "Download", onChoose: save }] : []),
          ...(session.agent === undefined || !allFiles ? [] : [{ label: "Add to this chat", onChoose: addToChat }]),
        ]
  /** What was chosen in the menu, which is done once that is gone. */
  const picked = useRef<Item>(undefined)
  const menuFor = (e: MouseEvent) => {
    if ((e.target as Element).closest("[data-part=naming]")) return
    const at = (e.target as Element).closest<HTMLElement>("[data-name], [data-in]")
    const { name, in: folder = path } = at?.dataset ?? {}
    setAbout(name === undefined ? "folder" : "chosen")
    if (name === undefined) {
      if (folder !== path || chosen.names.length > 0) pick(folder, NOTHING)
    } else if (folder !== path || !selected.has(name)) pick(folder, { names: [name], last: name, from: name })
  }

  /** Such as of a disk that was taken out. What was in there is no use any more. */
  const isGone = error && !(error instanceof Disconnected)
  const isOld = place.view.status === "online" && place.view.protocol < BROWSES_SINCE
  const shown = (() => {
    if (isOld) return <Empty title={`Update Veynode on ${place.name} to see its files here`} sticker="monitor" />
    if (!data && place.view.status !== "online") return <NotConnected place={place} />
    if (view === "columns" && !data?.isKept) {
      const way = wayTo(path, homeOf(place), place.name).map((one) => one.path)
      return <DiskColumns ref={list} place={place} way={way} chosen={chosen} picked={pickedEntries} handsOf={handsOf} />
    }
    if (inTrash && trashed.data?.closed)
      return (
        <Empty title="macOS shows the Trash only to programs with Full Disk Access" sticker="trash">
          <Button variant="outline" onClick={() => navigator.openOverlay("disk-access", { param: on })}>
            Allow it
          </Button>
        </Empty>
      )
    if (isGone) return <Empty title={error.message} state="failed" />
    if (!data) return <Waiting />
    if (data.isKept) return <KeptFolder place={place} folder={data} asks={undefined} className="m-auto max-w-sm p-6" />
    if (entries.length === 0)
      return <Empty title={data.entries.length > 0 ? "Only hidden files are here" : "Nothing here yet"} />
    const hands = handsOf(path, entries, chosen)
    if (view === "icons") return <DiskIcons ref={list} place={place} entries={entries} hands={hands} />
    if (view === "gallery")
      return <DiskGallery picked={pickedEntries} ref={list} place={place} entries={entries} hands={hands} />
    return (
      <>
        {!phone && <RowsHead />}
        <DiskRows ref={list} entries={entries} hands={hands} />
      </>
    )
  })()

  const room = (
    <div
      ref={box}
      data-part="rows"
      data-view={view}
      data-picking={chosen.names.length > 0 ? "" : undefined}
      data-scrolls=""
      tabIndex={0}
      aria-label={`Files in ${path}`}
      aria-activedescendant={chosen.last === undefined ? undefined : idOf({ label: tab }, chosen.last)}
      onKeyDown={(e) => e.target === e.currentTarget && press(e)}
      onKeyUp={lift}
      // It goes along to the folder the person goes on in.
      onFocus={() => looking && looking.tab !== tab && setLooking(looked && { tab })}
      onMouseDown={keepKeys}
      onPointerDown={view === "columns" ? undefined : (e) => handsOf(path, entries, chosen).onBand?.(e)}
      onContextMenuCapture={menuFor}
      onClick={(e) => !(e.target as Element).closest("[data-name], button, [data-part=preview]") && setChosen(NOTHING)}
      {...dropsAt(here, "room")}
    />
  )
  const viewStop = useOneStop("x")
  const above = path === homeOf(place) ? undefined : parentOf(path)
  const hasFoot = chosen.names.length > 0 && !isGone
  /** On a phone it is at the foot, for the thumb, and what can be done with what is chosen takes its place. */
  const head = (
    <header data-part="head" onMouseDown={keepKeys}>
      {phone ? (
        // The folder is no page: Back leaves the tab, and this the folder, as far as the way beside it goes. The one it
        // comes from is not chosen there: what can be done with that would take the place of this button.
        <Tool
          label="Folder above"
          isGlass
          onClick={() => above !== undefined && enter(above)}
          disabled={above === undefined}
        >
          <ArrowUpIcon />
        </Tool>
      ) : (
        <div data-part="trail">
          <Tool label="Back" onClick={() => trail.back?.()} disabled={!trail.back}>
            <ChevronLeftIcon />
          </Tool>
          <Tool label="Forward" onClick={() => trail.forward?.()} disabled={!trail.forward}>
            <ChevronRightIcon />
          </Tool>
        </div>
      )}
      <div data-part="address" data-glass-rim={phone || undefined}>
        <ComputerMenu at={place} path={path} project={project} onGo={onGo} />
        <Crumbs place={place} path={path} home={homeOf(place)} onGo={onGo} />
        <Tool label="Search files" onClick={() => dialog("disk-find")}>
          <SearchIcon />
        </Tool>
      </div>
      {/* The round buttons at the foot of a phone have no room for a word. */}
      {inTrash &&
        (phone ? (
          <Tool label="Empty Trash" isGlass onClick={emptyTrash}>
            <Trash2Icon />
          </Tool>
        ) : (
          <Button variant="ghost" size="sm" onClick={emptyTrash}>
            Empty…
          </Button>
        ))}
      {!phone && !inTrash && (
        <Tool label="New folder" onClick={() => void makeFolder()} disabled={!data || data.isKept}>
          <FolderPlusIcon />
        </Tool>
      )}
      {opens.beside && <BesideButton here={{ place, path }} onOpen={opens.beside} />}
      {!phone && (
        <div data-part="views" role="group" aria-label="View" {...viewStop}>
          {IN_ORDER.map((one) => (
            <Tool key={one} label={LOOKS[one].name} isOn={view === one} isPart onClick={() => setLayout({ view: one })}>
              {LOOKS[one].icon}
            </Tool>
          ))}
        </div>
      )}
      {phone ? (
        <Tool label="More" isGlass onClick={() => dialog("disk-view")}>
          <EllipsisIcon />
        </Tool>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="How files are shown" />}>
            {/* Where the views have buttons of their own, theirs says it already. */}
            <span data-part="view">{LOOKS[view].icon}</span>
            <EllipsisIcon data-part="more-views" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuRadioGroup value={view} onValueChange={(view: View) => setLayout({ view })}>
              {IN_ORDER.map((one) => (
                <DropdownMenuRadioItem key={one} value={one} closeOnClick>
                  {LOOKS[one].icon}
                  {LOOKS[one].name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup
              value={order.by}
              onValueChange={(to: Sort) => setLayout({ order: orderBy(order, to) })}
            >
              {SORTS.map((one) => (
                <DropdownMenuRadioItem key={one} value={one} closeOnClick>
                  {SORT_NAMES[one]}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSwitchItem
              checked={order.down}
              onCheckedChange={(down) => setLayout({ order: { ...order, down } })}
            >
              Reverse order
            </DropdownMenuSwitchItem>
            <DropdownMenuSeparator />
            <DropdownMenuSwitchItem
              checked={foldersFirst}
              onCheckedChange={(foldersFirst) => setLayout({ foldersFirst })}
            >
              Folders first
            </DropdownMenuSwitchItem>
            <DropdownMenuSwitchItem checked={showsHidden} onCheckedChange={(showsHidden) => setLayout({ showsHidden })}>
              Hidden files
            </DropdownMenuSwitchItem>
            {canSeeTrash(place) && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => (places?.trash === undefined ? emptyTrash() : onGo({ place, path: places.trash }))}
                >
                  <Trash2Icon />
                  Trash
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </header>
  )
  return (
    <>
      {talk.mark}
      {!phone && head}
      {phone ? (
        <div key={path} {...room.props}>
          {shown}
        </div>
      ) : (
        <ContextMenu
          key={view === "columns" ? view : path}
          onOpenChange={(opens, details) => {
            if (opens && isHolding()) return details.cancel()
            if (opens) picked.current = undefined
          }}
          onOpenChangeComplete={(opens) => !opens && picked.current?.onChoose?.()}
        >
          <ContextMenuTrigger render={room}>{shown}</ContextMenuTrigger>
          <DropdownMenuContent className="w-64" finalFocus={() => !(canName && picked.current?.names)}>
            <MenuItems items={items} onPick={(one) => (picked.current = one)} />
          </DropdownMenuContent>
        </ContextMenu>
      )}
      {looked && looking?.tab === tab && (
        <Look
          place={place}
          path={childOf(path, looked.name)}
          entry={looked}
          among={several.length > 0 ? { at: several.indexOf(looked.name), of: several.length } : undefined}
          leaves={looking.leaves === true}
          thumbOf={() =>
            [...(box.current?.querySelectorAll(`[data-name="${CSS.escape(looked.name)}"]`) ?? [])]
              .find((one) => (one as HTMLElement).dataset.in === path)
              ?.querySelector("[data-part=thumb], [data-slot=sticker], img, svg")
          }
          onStep={stepLook}
          onOpen={() => {
            setLooking(undefined)
            openEntry(path, looked)
          }}
          onClose={endLook}
          onGone={() => setLooking((now) => (now?.tab === tab && now.leaves ? undefined : now))}
          onKeyDown={(e) => {
            // One that was reached with the keys is pressed with them.
            if (
              (e.key === " " || e.key === "Enter" || e.key === "Tab") &&
              (e.target as Element).closest("button, a, header")
            )
              return
            press(e)
          }}
          onKeyUp={lift}
        />
      )}
      {data && !isGone && (!phone || data.more) && (
        <p data-part="more">
          <span>
            {[
              chosen.names.length > 0
                ? `${chosen.names.length} of ${entries.length} selected`
                : `${entries.length} ${entries.length === 1 ? "item" : "items"}`,
              weight > 0 && weightOf(weight),
              data.more && "not all files are shown",
            ]
              .filter(Boolean)
              .join(", ")}
          </span>
          {data.free !== undefined && <span>{weightOf(data.free)} available</span>}
        </p>
      )}
      {/* For a finger, which has no menu and nothing to drag with on a phone. */}
      {phone && !hasFoot && head}
      {hasFoot && (
        <footer data-part="foot" onMouseDown={keepKeys}>
          {/* The capsule under the buttons of a phone. */}
          {phone && <i data-part="glass" data-glass-rim aria-hidden />}
          <button type="button" data-part="all" onClick={() => (hasAll ? setChosen(NOTHING) : chooseAll())}>
            <span>{chosen.names.length} selected</span>
            <span>{hasAll ? "Deselect all" : "Select all"}</span>
          </button>
          {only && (
            <Tool label="Rename" onClick={rename}>
              <PencilIcon />
            </Tool>
          )}
          {!inTrash && (
            <Tool label="Move to Trash" onClick={trash}>
              <Trash2Icon />
            </Tool>
          )}
          {canReturn && (
            <Tool label="Put back" onClick={giveBack}>
              <Undo2Icon />
            </Tool>
          )}
          {/* No room for a button each: from here on a dialog has them. */}
          {canSave && !canAct && (
            <Tool label="Download" onClick={save}>
              <DownloadIcon />
            </Tool>
          )}
          <Tool label="Move to…" onClick={() => dialog("disk-move")}>
            <FolderInputIcon />
          </Tool>
          {canAct && (
            <Tool label="More" onClick={() => dialog("disk-more")}>
              <EllipsisIcon />
            </Tool>
          )}
          <Button onClick={send}>Send to…</Button>
        </footer>
      )}
    </>
  )
}

/** `names`: a name is written then, and the focus is not to go back to the files. */
type Item = {
  names?: true
  label: string
  keys?: string
  destructive?: boolean
  /** A menu of its own beside the item, which then does nothing by itself. */
  sub?: Item[]
  onChoose?: () => unknown
}

/** By then the page is in the other layout, after a turn. */
const TURNS_MS = 2000

/** The Quick look that was open as its tab was taken off the page: beside a chat the next one comes a moment later. */
let lookLeft: { tab: string; name: string | undefined; at: number } | undefined

const hasJustLooked = (tab: string) => lookLeft?.tab === tab && Date.now() - lookLeft.at < TURNS_MS
/** The files that had the keys when a pane came beside them: they are drawn anew there, and are to have them again. */
let keysGoOn: { tab: string; until: number } | undefined
const SPLITS_MS = 1000
/** So long after it led somewhere a dialog is gone. */
const DIALOG_GOES_MS = 1000
/** Held down the arrows go over many files: only the one they rest at is shown beside them. */
const RESTS_MS = 200
/** The space bar held down for longer than this ends the look when it is let go, as in the Finder. */
const GLANCE_MS = 500
/** So long after a letter the next one goes on with the same name. */
const TYPING_MS = 800
/** Keys that do something here, though maybe not now. */
const isOurs = ({ key, metaKey, ctrlKey, altKey, shiftKey }: KeyboardEvent) =>
  metaKey || ctrlKey
    ? !altKey && (shiftKey ? "dghn" : "acdiovyz[]1234").includes(key.toLowerCase())
    : key === " " || key === "Enter"

/** The lines of the menu of the files. */
function MenuItems({ items, onPick }: { items: (Item | "line")[]; onPick: (item: Item) => void }) {
  return items.map((item, i) =>
    item === "line" ? (
      <DropdownMenuSeparator key={i} />
    ) : item.sub ? (
      <DropdownMenuSub key={item.label}>
        <DropdownMenuSubTrigger>{item.label}</DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="max-w-72">
          {item.sub.map((one) => (
            <DropdownMenuItem key={one.label} onClick={() => onPick(one)}>
              <span className="min-w-0 truncate">{one.label}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    ) : (
      <Fragment key={item.label}>
        <DropdownMenuItem variant={item.destructive ? "destructive" : "default"} onClick={() => onPick(item)}>
          {item.label}
          {item.keys && (
            <span className="ml-auto pl-4 text-xs text-muted-foreground">{written(item.keys, isMac())}</span>
          )}
        </DropdownMenuItem>
      </Fragment>
    ),
  )
}

function Tool({
  label,
  disabled = false,
  isOn,
  isPart = false,
  isGlass,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean | undefined
  isOn?: boolean
  /** Of several with one stop for the Tab key. */
  isPart?: boolean
  /** A capsule of glass of its own, at the foot of a phone. */
  isGlass?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      aria-pressed={isOn}
      data-glass-rim={isGlass || undefined}
      tabIndex={isPart ? -1 : undefined}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

/** Two folders side by side, to drag from one to the other: this one again, or what is on another computer. */
function BesideButton({ here, onOpen }: { here: Folder; onOpen: (folder: Folder) => void }) {
  const { places } = useNodes()
  const others = places.flatMap((place) => {
    const path = homeOf(place)
    return place !== here.place && path !== undefined && canBrowse(place) ? [{ place, path }] : []
  })
  const label = "Open beside"
  if (others.length === 0)
    return (
      <Tool label={label} onClick={() => onOpen(here)}>
        <Columns2Icon />
      </Tool>
    )
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={label} title={label} />}>
        <Columns2Icon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {others.map((folder) => (
          <DropdownMenuItem key={placeKey(folder.place)} onClick={() => onOpen(folder)}>
            <ComputerIcon place={folder.place} size={20} />
            {folder.place.name}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => onOpen(here)}>This folder again</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const Waiting = () => (
  // Mostly it is here in a moment: a spinner would only flash.
  <div className="grid flex-1 animate-in place-items-center delay-300 fill-mode-both fade-in">
    <Spinner />
  </div>
)
