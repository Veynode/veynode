import { useMutation, useQuery } from "@tanstack/react-query"
import { SettingButton } from "@veynode/chat"
import { useMode } from "@veynode/navigation/react"
import type { Folder } from "@veynode/protocol"
import {
  Actions,
  ActionsRow,
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogScroll,
  DialogTitle,
  DialogTrigger,
  Input,
  Item,
  ItemContent,
  ItemMedia,
  ItemTitle,
  partOf,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SearchInput,
  Spinner,
  Sticker,
  toast,
  useChoice,
  useMediaQuery,
} from "@veynode/ui"
import { heightSample, VirtualList, type VirtualListHandle } from "@veynode/virtual-list"
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CornerLeftUpIcon,
  FolderPlusIcon,
  PlusIcon,
} from "lucide-react"
import {
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import { Disconnected } from "../../data/link"
import type { Place } from "../../data/nodes"
import { nodeMutation } from "../../data/queries"
import { connected } from "../../shell/connected"
import { FolderIcon } from "../../shell/FolderIcon"
import { newsOf } from "../../shell/reach"
import { tell } from "../../shell/tell"
import { useListQuery } from "./use-list-query"
import { chosenLook } from "../../shell/use-row-choice"
import { useShake } from "../../shell/use-shake"
import {
  enterAction,
  filterFolders,
  filterRecent,
  highlightPieces,
  instantPathMove,
  isValidFolderName,
  parentMove,
  type PathTarget,
  pathTarget,
  type Range,
} from "./folder-filter"
import { folderName, NO_FOLDER } from "./folder-name"
import { KeptFolder, useAskedByMac } from "../bench/KeptFolder"
import { folderQuery } from "./queries"

export type FolderPickerProps = {
  /** The computer it is on. */
  place: Place
  /** The folder the agent will work in, an absolute path. Without one it gets an empty folder of its own. */
  value: string | undefined
  /** Folders used before, the last one first. */
  recent: string[]
  onChange: (path: string | undefined) => void
  /** It adds one to those there are: a + with these words. */
  adds?: string
  /** Of `adds` only the +, where it stands right after the folders. */
  short?: boolean
  /** While the same one is looked for on `place`: that of another computer, which stands there until then. */
  standIn?: { place: Place; path: string } | undefined
  /** It opens once, without a press on it. `onOpened` takes that back. */
  opens?: boolean
  onOpened?: () => void
}

/** The folder an agent works in: one used before, or any other by walking to it. */
export function FolderPicker({
  place,
  value,
  recent,
  onChange,
  adds,
  short = false,
  standIn,
  opens = false,
  onOpened,
}: FolderPickerProps) {
  const shown = standIn ?? { place, path: value }
  const phone = useMode() === "stack"
  const canPoint = useMediaQuery("(any-hover: hover)")
  const [open, setOpen] = useState(false)
  const opened = useEffectEvent(() => onOpened?.())
  useEffect(() => {
    if (!opens) return
    setOpen(true)
    opened()
  }, [opens])
  const search = useRef<HTMLInputElement>(null)
  const choose = (path?: string) => {
    onChange(path)
    setOpen(false)
  }
  const button = (
    <SettingButton
      className="gap-1.5"
      aria-label={adds ?? `Folder: ${shown.path ? folderName(shown.path) : "none"}`}
      title={short ? adds : undefined}
    />
  )
  const label = adds ? (
    <>
      <PlusIcon />
      {!short && adds}
    </>
  ) : (
    <>
      <FolderIcon {...shown} size={20} flat={false} />
      <span className="truncate">{shown.path ? folderName(shown.path) : NO_FOLDER}</span>
      <ChevronDownIcon />
    </>
  )
  if (phone)
    return (
      <Dialog open={open} onOpenChange={(to) => setOpen(to)}>
        <DialogTrigger render={button}>{label}</DialogTrigger>
        <DialogContent>
          <FolderChoices place={place} value={value} recent={recent} onChoose={choose} title={adds} />
        </DialogContent>
      </Dialog>
    )
  // To close the toast about a folder is not to be done with the folders.
  const inToast = (at: EventTarget | null) => at instanceof Element && at.closest("[data-slot=toaster]") !== null
  const change = (to: boolean, event: Event) =>
    setOpen(to || inToast(event.target) || (event instanceof FocusEvent && inToast(event.relatedTarget)))
  return (
    <Popover open={open} onOpenChange={(to, { event }) => change(to, event)}>
      <PopoverTrigger render={button}>{label}</PopoverTrigger>
      {/* As high in every folder, as for a finger. */}
      <PopoverContent
        align="start"
        initialFocus={canPoint ? search : false}
        // Under its button or over it, as high as the room there, and never beside it over what else is to be chosen.
        collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
        // For a finger, over its button rather than under the keyboard.
        {...(!canPoint && { collisionAvoidance: { side: "shift", align: "shift" }, sticky: true })}
        className="flex h-[min(520px,var(--available-height))] w-80 flex-col gap-0 overflow-hidden p-0"
      >
        <Walk place={place} from={value} recent={recent} onChoose={choose} searchRef={search} />
      </PopoverContent>
    </Popover>
  )
}

/** The same for a finger, in a dialog. */
export function FolderChoices({
  place,
  value,
  recent,
  onChoose,
  title = "Work in",
}: {
  place: Place
  value: string | undefined
  recent: string[]
  onChoose: (path?: string) => void
  title?: string | undefined
}) {
  const phone = useMode() === "stack"
  const canPoint = useMediaQuery("(any-hover: hover)")
  const search = useRef<HTMLInputElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const walk = useWalk(place, value)
  const { folder, problem, asks, naming } = walk
  const filter = useFolderFilter({ place, recent, onChoose, walk, search, scroll, canPoint })
  const { query, filteredRecent, filteredFolders, target, chosen, listId, optionId, field, point, leave } = filter
  return (
    // On a phone `data-tall` on `DialogScroll` makes the drawer full height and keeps it still while the keyboard is up.
    <div className="grid min-h-0 grid-rows-[auto_auto_minmax(0,1fr)_auto] gap-4 in-data-[slot=dialog-content]:h-[min(32rem,calc(100dvh-5rem-var(--keyboard-inset,0px)))]">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
      </DialogHeader>
      <div data-keyboard-field="" className="z-10">
        <SearchInput ref={search} label="Filter folders" autoFocus={canPoint && !phone} value={query} {...field} />
      </div>
      <DialogScroll
        ref={scroll}
        data-tall=""
        id={listId}
        role="listbox"
        aria-label="Folders"
        onPointerLeave={leave}
        className="flex scroll-pt-15 flex-col gap-3 *:flex-none"
      >
        {target && (
          <Actions>
            <ChoiceRow
              id={optionId(pathRowId(target))}
              rowId={pathRowId(target)}
              active={chosen === pathRowId(target)}
              icon={targetIcon(target)}
              name={targetTitle(target)}
              detail={targetDetail(target)}
              onPointerMove={point(pathRowId(target))}
              onClick={() => filter.openTarget(target)}
            />
          </Actions>
        )}
        {filteredRecent.length > 0 && (
          <Actions>
            {filteredRecent.map((one) => {
              const id = recentRowId(one.path)
              return (
                <ChoiceRow
                  key={one.path}
                  id={optionId(id)}
                  rowId={id}
                  active={chosen === id}
                  icon={<FolderIcon place={place} path={one.path} size="row" />}
                  name={<Marked text={one.name} ranges={one.ranges} />}
                  detail={one.detail}
                  chosen={one.path === value}
                  onPointerMove={point(id)}
                  onClick={() => onChoose(one.path)}
                />
              )
            })}
          </Actions>
        )}
        {/* The rows fade away under its foot, which at rest is the space over them. */}
        <div className="sticky top-0 z-10 -mb-3 flex flex-none items-center gap-1 bg-[linear-gradient(to_top,transparent,var(--popover)_0.75rem)] pt-1 pb-3 pl-3.5">
          <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{folder?.path}</span>
          <Button
            variant="ghost"
            size="icon-lg"
            className="flex-none"
            aria-label="New folder"
            aria-expanded={naming}
            disabled={!folder || folder.isKept}
            onClick={filter.toggleNaming}
          >
            <FolderPlusIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon-lg"
            className="flex-none"
            aria-label="The folder above"
            disabled={!folder?.parent}
            onClick={() => filter.navigate(folder?.parent ?? undefined)}
          >
            <CornerLeftUpIcon />
          </Button>
        </div>
        {problem && (
          <p role="alert" className="px-3.5 text-sm text-destructive">
            {problem}
          </p>
        )}
        <KeptFolder place={place} folder={folder} asks={asks} className="px-3.5" />
        {folder && (naming || filteredFolders.length > 0) && (
          <div>
            {naming && (
              <ActionsRow part={filteredFolders.length ? "first" : "only"}>
                <NewFolder
                  forFinger
                  place={place}
                  inside={folder.path}
                  onMade={filter.navigate}
                  onCancel={filter.cancelNaming}
                />
              </ActionsRow>
            )}
            <FolderRows place={place} filter={filter} forFinger naming={naming} />
          </div>
        )}
        <EmptyFolders filter={filter} folder={folder} naming={naming} forFinger />
      </DialogScroll>
      <DialogFooter>
        {value && (
          <Button variant="ghost" size="lg" onClick={() => onChoose()}>
            Work without a folder
          </Button>
        )}
        <Button size="lg" disabled={!folder || folder.isKept} onClick={() => folder && onChoose(folder.path)}>
          <span className="truncate">Use {folder && folderName(folder.path)}</span>
        </Button>
      </DialogFooter>
    </div>
  )
}

/** From folder to folder, starting in `from`. */
function useWalk(place: Place, from: string | undefined) {
  const [path, setPath] = useState(from)
  const asked = useQuery(folderQuery(place, path))
  // The one to start from may be gone: then from the home folder.
  const lost = asked.isError && path !== undefined && path === from
  const home = useQuery({ ...folderQuery(place, undefined), enabled: lost })
  const found = lost ? home.data : asked.data
  // The last one stays until the next is there, and where that cannot be opened.
  const [folder, setFolder] = useState(found)
  if (found && found !== folder) setFolder(found)
  const last = lost ? home : asked
  const waits = last.isPaused || last.error instanceof Disconnected
  /** Only where there is no folder to show, or it would push that down. */
  const problem = folder
    ? undefined
    : waits
      ? (newsOf(place) ?? "Not connected")
      : last.isError
        ? "Your folders cannot be opened"
        : undefined
  const refused = useEffectEvent((error: Error) => {
    if (path === undefined) return
    if (error instanceof Disconnected) tell(error)
    else toast.error("This folder cannot be opened", { sticker: "folder", detail: folderName(path) })
  })
  useEffect(() => {
    if (asked.error) refused(asked.error)
  }, [asked.error])
  /** Whether a new folder is being given its name, in the one that is shown. */
  const [naming, setNaming] = useState(false)
  const go = (to: string | undefined) => {
    if (!connected(place.node)) return false
    setNaming(false)
    // The one that could not be opened may be chosen again.
    if (to === path) void asked.refetch()
    else setPath(to)
    return true
  }
  const isOpening = last.isFetching && last.data === undefined
  const opening = isOpening ? { path: lost ? undefined : path } : undefined
  /** Whether that is the one that is shown, as it was asked for: `~/a` has another path once it is open. */
  const isIn = (one: string) => one === path && asked.data !== undefined
  const asks = useAskedByMac(place, path, asked.isFetching && asked.data === undefined)
  return { folder, opening, isIn, problem, asks, go, naming, setNaming }
}

type NavItem =
  | { id: string; kind: "path"; target: PathTarget }
  | { id: string; kind: "recent"; path: string }
  | { id: string; kind: "folder"; path: string }

type QueryEntry = {
  text: string
  /** Set while waiting for an arbitrary typed path to open; clears derived query once a new `folder` arrives. */
  forFolder?: Folder | undefined
  waiting?: boolean
}

const pathRowId = (target: PathTarget) => `path:${target.detail}`
const recentRowId = (path: string) => `recent:${path}`
/** By its name: a link has the path of the folder it leads to, which may be there too. */
const folderRowId = (name: string) => `folder:${name}`

const targetTitle = (target: PathTarget) => (target.kind === "up" ? `Go up to ${target.label}` : `Open ${target.label}`)

const targetDetail = (target: PathTarget) => (target.detail !== target.label ? target.detail : undefined)

const targetIcon = (target: PathTarget) =>
  target.kind === "up" ? (
    <CornerLeftUpIcon className="size-4 flex-none text-muted-foreground" />
  ) : (
    <ArrowRightIcon className="size-4 flex-none text-muted-foreground" />
  )

/**
 * Shared filter, path-navigation, keyboard-choice and quick-create logic for both the desktop popover (`Walk`) and the
 * phone/dialog view (`FolderChoices`).
 */
function useFolderFilter({
  place,
  recent,
  onChoose,
  walk,
  search,
  scroll,
  canPoint,
}: {
  place: Place
  recent: string[]
  onChoose: (path?: string) => void
  walk: ReturnType<typeof useWalk>
  search: RefObject<HTMLInputElement | null>
  scroll: RefObject<HTMLDivElement | null>
  canPoint: boolean
}) {
  const { folder, opening, isIn, go, naming, setNaming } = walk
  const [entry, setEntry] = useState<QueryEntry>({ text: "" })

  const query = entry.waiting && folder !== entry.forFolder ? "" : entry.text
  const { query: words, onKeyDownCapture } = useListQuery(query)
  const rows = useRef<VirtualListHandle>(null)
  const trimmed = words.trim()
  const hasQuery = trimmed !== ""
  const target = pathTarget(words, folder, opening)
  const filteredRecent = useMemo(() => filterRecent(recent, words), [recent, words])
  const filteredFolders = useMemo(
    () => filterFolders(folder?.folders ?? [], words).map((one) => ({ ...one, id: folderRowId(one.name) })),
    [folder, words],
  )

  const { navItems, ids } = useMemo(() => {
    const navItems: NavItem[] = [
      ...(target ? [{ id: pathRowId(target), kind: "path" as const, target }] : []),
      ...filteredRecent.map((one) => ({ id: recentRowId(one.path), kind: "recent" as const, path: one.path })),
      ...filteredFolders.map((one) => ({ id: one.id, kind: "folder" as const, path: one.path })),
    ]
    return { navItems, ids: navItems.map((one) => one.id) }
  }, [target, filteredRecent, filteredFolders])
  const { chosen, choose, step, field: ariaField, listId, optionId } = useChoice(ids, canPoint && hasQuery)

  const focusSearch = () => {
    if (canPoint) search.current?.focus({ preventScroll: true })
  }

  const navigate = (to: string | undefined) => {
    if (!go(to)) return
    setEntry({ text: "" })
    choose(undefined)
    focusSearch()
  }

  const openTarget = (next: PathTarget) => {
    if (next.path !== undefined && (next.path === folder?.path || isIn(next.path))) {
      setEntry({ text: "" })
      choose(undefined)
      focusSearch()
      return
    }
    if (!go(next.path)) return
    // Known destinations (`..`, `~`) clear immediately; arbitrary typed paths wait until the node opens them.
    if (next.kind === "up" || next.kind === "home") {
      setEntry({ text: "" })
      choose(undefined)
    } else {
      setEntry({ text: query, forFolder: folder, waiting: true })
    }
    focusSearch()
  }

  const toggleNaming = () => {
    setEntry({ text: "" })
    choose(undefined)
    setNaming(!naming)
  }

  const cancelNaming = () => {
    setNaming(false)
    focusSearch()
  }

  const creating = useMutation({
    ...nodeMutation("folder/create", place.node),
    onSuccess: ({ path }) => navigate(path),
    onError: (err) => {
      if (err instanceof Disconnected) tell(err)
      else toast.error(err.message || "The folder could not be made", { sticker: "folder", detail: trimmed })
    },
  })

  const canCreate =
    query === words &&
    hasQuery &&
    // Until the next one is there it would be made in the one before.
    opening === undefined &&
    !target &&
    filteredRecent.length === 0 &&
    filteredFolders.length === 0 &&
    folder !== undefined &&
    !folder.isKept &&
    !naming &&
    isValidFolderName(trimmed)

  const createFromQuery = () => {
    if (!canCreate || !folder || creating.isPending) return
    creating.mutate({ path: folder.path, name: trimmed })
  }

  const onChange = (next: string) => {
    const move = instantPathMove(query, next, folder, opening)
    if (move) {
      navigate(move.to)
      return
    }
    setEntry({ text: next })
    choose(undefined)
    scroll.current?.scrollTo({ top: 0 })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return

    if (event.key === "Escape") {
      if (query === "") return
      // First Escape clears the filter without closing the picker.
      event.preventDefault()
      event.stopPropagation()
      setEntry({ text: "" })
      choose(undefined)
      scroll.current?.scrollTo({ top: 0 })
      return
    }

    if (event.altKey && event.key === "ArrowUp" && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      const up = parentMove(folder, opening)
      if (!up) return
      event.preventDefault()
      navigate(up.to)
      return
    }

    const next = step(event)
    if (next !== undefined) {
      if (!scrollRowIntoView(scroll.current, next)) rows.current?.scrollTo(next)
      return
    }

    if (event.key !== "Enter" || event.repeat) return
    const useDirectly = event.metaKey || event.ctrlKey
    if (event.altKey || event.shiftKey) return

    const active = chosen === undefined ? undefined : navItems.find((one) => one.id === chosen)
    const action = enterAction({ active, hasQuery, useDirectly, folder, isOpening: opening !== undefined })
    if (!action) {
      if (opening !== undefined) event.preventDefault()
      return
    }
    event.preventDefault()
    if (action.kind === "open-target") openTarget(action.target)
    else if (action.kind === "open-folder") navigate(action.path)
    else onChoose(action.path)
  }

  const point = (id: string) => (event: PointerEvent) => {
    if (event.pointerType !== "touch" && (event.movementX !== 0 || event.movementY !== 0)) choose(id)
  }

  const leave = (event: PointerEvent) => {
    if (event.pointerType !== "touch" && !hasQuery) choose(undefined)
  }

  return {
    rows,
    query,
    trimmed,
    hasQuery,
    filteredRecent,
    filteredFolders,
    target,
    chosen,
    listId,
    optionId,
    field: {
      ...ariaField,
      onKeyDownCapture,
      onChange: (event: { target: { value: string } }) => onChange(event.target.value),
      onKeyDown,
    },
    point,
    leave,
    navigate,
    openTarget,
    toggleNaming,
    cancelNaming,
    canCreate,
    creating: creating.isPending,
    createFromQuery,
  }
}

/** Scrolls an active option into view within its scroll container without moving the page window. */
function scrollRowIntoView(container: HTMLElement | null, id: string) {
  if (!container) return false
  const row = container.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"]`)
  if (!row) return false
  const box = container.getBoundingClientRect()
  const item = row.getBoundingClientRect()
  const style = getComputedStyle(container)
  const padTop = Number.parseFloat(style.scrollPaddingTop) || 0
  const padBottom = Number.parseFloat(style.scrollPaddingBottom) || 0
  const top = box.top + padTop
  const bottom = box.bottom - padBottom
  if (item.top < top) container.scrollTo({ top: container.scrollTop - (top - item.top) })
  else if (item.bottom > bottom) container.scrollTo({ top: container.scrollTop + (item.bottom - bottom) })
  return true
}

const buttonSample = {
  row: heightSample(
    <Button data-wide variant="ghost" className="w-full justify-start gap-2 px-2 font-normal">
      Sample
    </Button>,
  ),
}
const fingerSample = {
  row: heightSample(
    <ActionsRow part="middle">
      <div>Sample</div>
    </ActionsRow>,
  ),
}

function FolderRows({
  place,
  filter,
  forFinger = false,
  naming = false,
}: {
  place: Place
  filter: ReturnType<typeof useFolderFilter>
  forFinger?: boolean
  naming?: boolean
}) {
  const { filteredFolders, chosen: active, optionId, point, navigate, rows } = filter
  if (!filteredFolders.length) return null
  return (
    <VirtualList
      inListbox
      ref={rows}
      items={filteredFolders}
      samples={forFinger ? fingerSample : buttonSample}
      height={(_item, _width, by) => by.row}
    >
      {({ id, name, path, ranges }, index) => {
        const chosen = active === undefined ? undefined : id === active
        const hands = { id: optionId(id), rowId: id, onPointerMove: point(id), onClick: () => navigate(path) }
        const label = <Marked text={name} ranges={ranges} />
        if (!forFinger)
          return (
            <Row {...hands} place={place} path={path} chosen={chosen}>
              {label}
            </Row>
          )
        const offset = naming ? 1 : 0
        return (
          <ActionsRow part={partOf(index + offset, filteredFolders.length + offset)}>
            <ChoiceRow
              {...hands}
              active={!!chosen}
              icon={<FolderIcon place={place} path={path} size="row" />}
              name={label}
              end={<ChevronRightIcon className="size-4 flex-none text-muted-foreground" />}
            />
          </ActionsRow>
        )
      }}
    </VirtualList>
  )
}

function EmptyFolders({
  filter,
  folder,
  naming,
  forFinger = false,
}: {
  filter: ReturnType<typeof useFolderFilter>
  folder: ReturnType<typeof useWalk>["folder"]
  naming: boolean
  forFinger?: boolean
}) {
  if (!folder || folder.isKept || naming || filter.filteredFolders.length > 0 || filter.target) return null
  const message = !filter.hasQuery
    ? "No folders in here"
    : filter.filteredRecent.length > 0
      ? "No folder matches in here"
      : "No folder matches"
  return (
    <div
      className={
        forFinger ? "flex flex-col items-start gap-2 px-3.5 py-1" : "flex flex-col items-start gap-1 px-2 py-1.5"
      }
    >
      <p className={forFinger ? "text-sm text-muted-foreground" : "text-muted-foreground"}>{message}</p>
      {filter.canCreate && (
        <Button
          variant={forFinger ? "secondary" : "ghost"}
          size="sm"
          className={forFinger ? undefined : "-ml-3 gap-1.5 text-muted-foreground hover:text-foreground"}
          busy={filter.creating}
          onClick={filter.createFromQuery}
        >
          <FolderPlusIcon />
          <span className="truncate">Create &ldquo;{filter.trimmed}&rdquo;</span>
        </Button>
      )}
    </div>
  )
}

function Marked({ text, ranges }: { text: string; ranges: readonly Range[] }): ReactNode {
  if (ranges.length === 0) return text
  return highlightPieces(text, ranges).map((piece, i) =>
    piece.hit ? (
      <mark key={i} className="rounded-xs bg-primary/15 text-foreground">
        {piece.text}
      </mark>
    ) : (
      piece.text
    ),
  )
}

/** A new folder, as the first row of the list, with its name still to be written. Once it is made one is in it, and still has to choose it: the name may be wrong. */
function NewFolder({
  forFinger = false,
  place,
  inside,
  onMade,
  onCancel,
}: {
  /** The rows are those of `Actions`. */
  forFinger?: boolean
  place: Place
  inside: string
  onMade: (path: string) => void
  onCancel: () => void
}) {
  const [name, setName] = useState("")
  const { mutate, isPending, error } = useMutation({
    ...nodeMutation("folder/create", place.node),
    onSuccess: ({ path }) => onMade(path),
  })
  const field = useShake(error)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    // To React it is inside whatever the picker is in, which may be a form too.
    e.stopPropagation()
    if (name.trim() && !isPending) mutate({ path: inside, name })
  }
  const rest = (
    <>
      <Input
        ref={field}
        autoFocus
        data-bare=""
        // It looks as the names below do: the ground of its row says that it is a field.
        className={`-ml-px flex-1 bg-transparent! px-0 [--control:28px] ${forFinger ? "font-medium" : "md:text-sm pointer-coarse:text-base"}`}
        aria-label="Name of the new folder"
        placeholder="New folder"
        enterKeyHint="done"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || e.nativeEvent.isComposing) return
          // Only the name is given up, not the picker.
          e.stopPropagation()
          e.preventDefault()
          onCancel()
        }}
      />
      {name.trim() && (
        <Button
          type="submit"
          variant="ghost"
          size="icon-sm"
          className="-my-1 flex-none"
          aria-label="Create the folder"
          disabled={isPending}
        >
          {isPending ? <Spinner /> : <ArrowRightIcon />}
        </Button>
      )}
    </>
  )
  if (!forFinger)
    return (
      <form
        data-keyboard-field=""
        className="flex h-8 items-center gap-2 rounded-[10px] bg-foreground/5 pr-0.5 pl-[9px]"
        onSubmit={submit}
      >
        <Sticker kind="folder" size={20} flat={false} />
        {rest}
      </form>
    )
  return (
    <div role="listitem">
      <Item size="sm" className="bg-foreground/5" render={<form data-keyboard-field="" onSubmit={submit} />}>
        <ItemMedia variant="icon">
          <Sticker kind="folder" size="row" />
        </ItemMedia>
        {rest}
      </Item>
    </div>
  )
}

/** Those used before, and under them the folders one walks through: all in one that scrolls, or neither had room. */
function Walk({
  place,
  from,
  recent,
  onChoose,
  searchRef,
}: {
  place: Place
  from: string | undefined
  recent: string[]
  onChoose: (path?: string) => void
  searchRef: RefObject<HTMLInputElement | null>
}) {
  const canPoint = useMediaQuery("(any-hover: hover)")
  const walk = useWalk(place, from)
  const { folder, problem, asks, naming } = walk
  const scroll = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const filter = useFolderFilter({ place, recent, onChoose, walk, search: searchRef, scroll, canPoint })
  const { query, filteredRecent, target, chosen, listId, optionId, field, point, leave } = filter
  /** Who has scrolled into a folder begins at the first one in the next. */
  const toStart = useEffectEvent(() => {
    const [area, start] = [scroll.current!, list.current!.offsetTop]
    if (area.scrollTop > start) area.scrollTop = start
  })
  useLayoutEffect(() => toStart(), [folder?.path])
  const onContainerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (naming || event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
    if (event.key.length === 1 && event.key !== " ") searchRef.current?.focus({ preventScroll: true })
  }
  const hasAbove = Boolean(target) || filteredRecent.length > 0
  const rowChosen = (id: string) => (chosen === undefined ? undefined : chosen === id)
  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onContainerKeyDown}>
      <div className="flex-none border-b p-1.5">
        <SearchInput
          ref={searchRef}
          label="Filter folders"
          className="[--start:10px] [&>input]:[--control:32px] [&>input]:md:text-sm"
          value={query}
          {...field}
        />
      </div>
      <div
        ref={scroll}
        id={listId}
        role="listbox"
        aria-label="Folders"
        onPointerLeave={leave}
        className="relative min-h-0 flex-1 scroll-pt-10 overflow-y-auto overscroll-contain"
      >
        {target && (
          <div className="p-1.5">
            <PathRow
              id={optionId(pathRowId(target))}
              rowId={pathRowId(target)}
              target={target}
              chosen={rowChosen(pathRowId(target))}
              onPointerMove={point(pathRowId(target))}
              onClick={() => filter.openTarget(target)}
            />
          </div>
        )}
        {filteredRecent.length > 0 && (
          <div className={`p-1.5 ${target ? "border-t" : ""}`}>
            <p className="px-2 py-1 text-xs text-muted-foreground">Recent</p>
            {filteredRecent.map((one) => {
              const id = recentRowId(one.path)
              return (
                <Row
                  key={one.path}
                  id={optionId(id)}
                  rowId={id}
                  place={place}
                  path={one.path}
                  detail={one.detail}
                  chosen={rowChosen(id)}
                  onPointerMove={point(id)}
                  onClick={() => onChoose(one.path)}
                >
                  <Marked text={one.name} ranges={one.ranges} />
                </Row>
              )
            })}
          </div>
        )}
        {/* What `list` measures: the bar itself says where it sticks. */}
        <div ref={list} />
        <div
          className={`sticky -top-px z-10 flex items-center gap-1 border-b bg-popover py-1 pr-1.5 pl-3.5 ${hasAbove ? "border-t" : ""}`}
        >
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={folder?.path}>
            {folder?.path}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="New folder"
            aria-expanded={naming}
            disabled={!folder || folder.isKept}
            onClick={filter.toggleNaming}
          >
            <FolderPlusIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="The folder above"
            disabled={!folder?.parent}
            onClick={() => filter.navigate(folder?.parent ?? undefined)}
          >
            <CornerLeftUpIcon />
          </Button>
        </div>
        <div className="p-1.5">
          {problem && (
            <p role="alert" className="px-2 py-1 text-xs text-destructive">
              {problem}
            </p>
          )}
          {naming && folder && (
            <NewFolder place={place} inside={folder.path} onMade={filter.navigate} onCancel={filter.cancelNaming} />
          )}
          <KeptFolder place={place} folder={folder} asks={asks} className="px-2 py-1.5" />
          <EmptyFolders filter={filter} folder={folder} naming={naming} />
          <FolderRows place={place} filter={filter} />
        </div>
      </div>
      <div className="flex flex-none gap-1.5 border-t p-1.5">
        {from && (
          <Button variant="ghost" className="flex-none" onClick={() => onChoose()}>
            Work without a folder
          </Button>
        )}
        <Button
          className="min-w-0 flex-1"
          disabled={!folder || folder.isKept}
          onClick={() => folder && onChoose(folder.path)}
        >
          <span className="truncate">Use {folder && folderName(folder.path)}</span>
        </Button>
      </div>
    </div>
  )
}

function Row({
  id,
  rowId,
  place,
  path,
  detail,
  chosen,
  onPointerMove,
  onClick,
  children,
}: {
  id: string
  rowId: string
  place: Place
  path: string
  detail?: string | undefined
  chosen: boolean | undefined
  onPointerMove: (event: PointerEvent) => void
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      id={id}
      data-row-id={rowId}
      data-wide
      role="option"
      aria-selected={Boolean(chosen)}
      tabIndex={-1}
      variant="ghost"
      title={path}
      onPointerMove={onPointerMove}
      onClick={onClick}
      className={`w-full justify-start gap-2 px-2 font-normal ${chosenLook(chosen)}`}
    >
      <FolderIcon place={place} path={path} size={20} flat={false} />
      <span className="min-w-0 flex-1 truncate text-left">{children}</span>
      {detail && <span className="max-w-28 flex-none truncate text-xs text-muted-foreground">{detail}</span>}
    </Button>
  )
}

function PathRow({
  id,
  rowId,
  target,
  chosen,
  onPointerMove,
  onClick,
}: {
  id: string
  rowId: string
  target: PathTarget
  chosen: boolean | undefined
  onPointerMove: (event: PointerEvent) => void
  onClick: () => void
}) {
  const detail = targetDetail(target)
  return (
    <Button
      id={id}
      data-row-id={rowId}
      data-wide
      role="option"
      aria-selected={Boolean(chosen)}
      tabIndex={-1}
      variant="ghost"
      title={target.detail}
      onPointerMove={onPointerMove}
      onClick={onClick}
      className={`w-full justify-start gap-2 px-2 font-normal ${chosenLook(chosen)}`}
    >
      <span className="grid size-5 flex-none place-items-center">{targetIcon(target)}</span>
      <span className="min-w-0 flex-1 truncate text-left">{targetTitle(target)}</span>
      {detail && <span className="max-w-28 flex-none truncate text-xs text-muted-foreground">{detail}</span>}
    </Button>
  )
}

function ChoiceRow({
  id,
  rowId,
  icon,
  name,
  detail,
  chosen,
  active,
  end,
  onPointerMove,
  onClick,
}: {
  id: string
  rowId: string
  icon: ReactNode
  name: ReactNode
  detail?: string | undefined
  chosen?: boolean | undefined
  active: boolean
  end?: ReactNode | undefined
  onPointerMove: (event: PointerEvent) => void
  onClick: () => void
}) {
  return (
    <div>
      <Item
        id={id}
        data-row-id={rowId}
        size="sm"
        className={`text-left active:bg-foreground/5 ${active ? "bg-foreground/5" : ""}`}
        render={
          <button
            type="button"
            role="option"
            aria-selected={active}
            tabIndex={-1}
            onPointerMove={onPointerMove}
            onClick={onClick}
          />
        }
      >
        <ItemMedia variant="icon">{icon}</ItemMedia>
        <ItemContent className="min-w-0">
          <ItemTitle className="w-full">
            <span className="truncate">{name}</span>
          </ItemTitle>
          {detail && (
            <span data-slot="item-description" className="truncate text-muted-foreground">
              {detail}
            </span>
          )}
        </ItemContent>
        {chosen && <CheckIcon className="size-5 flex-none" />}
        {end}
      </Item>
    </div>
  )
}
