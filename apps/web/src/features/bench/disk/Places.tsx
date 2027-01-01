import { useQuery } from "@tanstack/react-query"
import type { Session } from "@veynode/protocol"
import {
  Button,
  ContextMenu,
  ContextMenuTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  Sticker,
} from "@veynode/ui"
import { atom, useAtom, useAtomValue } from "jotai"
import {
  ArrowDownToLineIcon,
  ChevronDownIcon,
  FileTextIcon,
  FolderIcon,
  HardDriveIcon,
  MonitorIcon,
} from "lucide-react"
import { type ReactNode, useEffect, useRef } from "react"

import { usePlaces, useSessions } from "../../../data/node"
import { useAppNavigator } from "../../../navigation"
import { isPlaceHeld, type Place, placeKey } from "../../../data/nodes"
import { ComputerIcon } from "../../../shell/ComputerIcon"
import { Divider } from "../../../shell/Divider"
import { isMac } from "../../../shell/shortcuts"
import { tell } from "../../../shell/tell"
import { useOneStop } from "../../../shell/use-one-stop"
import { useFollowed } from "../queries"
import { dropsAt, heldFromAtom, isHeldAtom, type Taker, takesAt } from "./held"
import { canActOn, setFavorite } from "./file-actions"
import { canBrowse, canSeeTrash, placesQuery } from "./queries"
import { PLACES } from "./layout"
import { useLayout } from "./shown"
import { placeOf, toTrash } from "./transfer"
import { homeOf, isInTrash, nameOf, recentFolders, type Spot } from "./where"

const MOST_PROJECTS = 6

export type Folder = { place: Place; path: string }
type Go = (to: Folder) => void
/** A folder in another tab. `beside`: in one next to this, where there is room. */
export type Opens = { inTab: Go; beside: Go | undefined }

/** The folders chats were in last, on the computers that can show theirs. */
export function useProjects(most = MOST_PROJECTS): Folder[] {
  const places = usePlaces()
  const sessions = useSessions()
  const chats = sessions.flatMap((session: Session) => {
    const on = places.find(({ node }) => node.has(session.id))
    return on && canBrowse(on) ? [{ on, session }] : []
  })
  return recentFolders(chats, homeOf, most).map(({ on, path }) => ({ place: on, path }))
}

/** The folders the person keeps at hand, of every computer that can show them. */
function useFavorites(): Folder[] {
  const places = usePlaces()
  return places.filter(canActOn).flatMap((place) => place.view.config.favorites.map((path) => ({ place, path })))
}

/** Once opened a computer stays so, in every tab: no row moves away from under the pointer. */
const openedAtom = atom<readonly string[]>([])

/** Where the window is narrow the folder comes first. */
// `--places-side` is what a side of the screen takes of the list beside that (disk.css).
const widthOf = (px: number) =>
  `calc(min(${px}px, max(${PLACES.least}px, 100% - ${PLACES.rest}px)) + var(--places-side, 0px))`

/** Beside the folder: where the person may want to go, or drop something. */
export function Places({
  tab,
  at,
  project,
  onGo,
  opens,
}: {
  tab: string
  at: Spot | undefined
  /** Of the chat they are beside: it comes first. */
  project: Folder | undefined
  onGo: Go
  opens: Opens
}) {
  const places = usePlaces()
  const favorites = useFavorites()
  const others = useProjects().filter((one) => one.place !== project?.place || one.path !== project.path)
  const isHome = project && project.path === homeOf(project.place)
  const projects = project && !isHome && canBrowse(project.place) ? [project, ...others] : others
  // Which computer a project is on is only said where they are not all on the same one.
  const isMixed = new Set(projects.map(({ place }) => placeKey(place))).size > 1
  const [opened, setOpened] = useAtom(openedAtom)
  const current = at?.on
  useEffect(() => {
    if (current !== undefined) setOpened((all) => (all.includes(current) ? all : [...all, current]))
  }, [current, setOpened])
  const isAt = (place: Place, path: string | undefined) => at?.on === placeKey(place) && at.path === path
  const nav = useRef<HTMLElement>(null)
  const [{ places: wide }, setLayout] = useLayout(tab)
  const setWide = (places: number) => setLayout({ places })
  const stop = useOneStop("y")
  const titleOf = ({ place, path }: Folder) => (places.length > 1 ? `${path} on ${place.name}` : path)
  const list = (
    <nav ref={nav} data-part="places" data-scrolls="" aria-label="Places" style={{ width: widthOf(wide) }} {...stop}>
      {favorites.length > 0 && <h2>Favorites</h2>}
      {favorites.map(({ place, path }) => (
        <FolderRow
          key={`${placeKey(place)} ${path}`}
          {...{ place, path, onGo, opens }}
          title={titleOf({ place, path })}
          isMixed={places.length > 1}
          isCurrent={isAt(place, path)}
          onForget={() => setFavorite(place, path, false)}
        />
      ))}
      {projects.length > 0 && <h2>Projects</h2>}
      {projects.map(({ place, path }) => (
        <FolderRow
          key={`${placeKey(place)} ${path}`}
          {...{ place, path, isMixed, onGo, opens }}
          title={titleOf({ place, path })}
          isCurrent={isAt(place, path)}
        />
      ))}
      <h2>Computers</h2>
      {places.map((place) => {
        const home = homeOf(place)
        const isOpen = opened.includes(placeKey(place))
        return (
          <div key={placeKey(place)} data-open={isOpen ? "" : undefined}>
            <PlaceRow
              name={place.name}
              detail={isPlaceHeld(place) ? undefined : "Not connected"}
              icon={<ComputerIcon place={place} size={20} />}
              isCurrent={isAt(place, home)}
              drop={{ on: placeKey(place), path: "" }}
              to={home === undefined ? undefined : { place, path: home }}
              onGo={onGo}
              opens={opens}
            />
            {isOpen && <Inside place={place} isAt={isAt} onGo={onGo} opens={opens} />}
          </div>
        )
      })}
      <TrashRow at={at} onGo={onGo} opens={opens} />
    </nav>
  )
  return (
    <>
      {list}
      <Divider
        label="Resize places"
        upright
        shareAt={({ clientX }) => {
          const room = nav.current?.parentElement
          if (!nav.current || !room) return undefined
          const most = Math.min(PLACES.most, room.clientWidth - PLACES.rest)
          const side = Number.parseFloat(getComputedStyle(nav.current).paddingLeft) - 8
          const px = clientX - nav.current.getBoundingClientRect().left - side
          return Math.round(Math.max(PLACES.least, Math.min(most, px)))
        }}
        onDraw={(px) => {
          if (nav.current) nav.current.style.width = widthOf(px)
        }}
        onShare={setWide}
        onReset={() => setWide(PLACES.usual)}
      />
    </>
  )
}

function Inside({
  place,
  isAt,
  ...how
}: {
  place: Place
  isAt: (place: Place, path: string) => boolean
  onGo: Go
  opens: Opens
}) {
  const { data } = useQuery({ ...placesQuery(place), ...useFollowed() })
  const row = (name: string, path: string, icon: ReactNode) => (
    <PlaceRow
      key={path}
      isInside
      name={name}
      icon={icon}
      isCurrent={isAt(place, path)}
      drop={{ on: placeKey(place), path }}
      to={{ place, path }}
      {...how}
    />
  )
  return (
    <>
      {data?.places.map(({ name, path }) => row(name, path, <PlaceIcon name={name} />))}
      {data?.disks.map(({ name, path }) => row(name, path, <HardDriveIcon aria-hidden />))}
    </>
  )
}

/** Drawn in a line, so that only the computers and the projects stand out. */
function PlaceIcon({ name }: { name: string }) {
  const Icon = { Desktop: MonitorIcon, Documents: FileTextIcon, Downloads: ArrowDownToLineIcon }[name] ?? FolderIcon
  return <Icon aria-hidden />
}

type FolderRowProps = Folder &
  Pick<PlaceRowProps, "title" | "isCurrent" | "onGo" | "opens" | "onForget"> & {
    /** Not all in this list are on the same computer. */
    isMixed: boolean
  }

/** A folder in a list of its own, and not in that of its computer. */
const FolderRow = ({ place, path, isMixed, ...row }: FolderRowProps) => (
  <PlaceRow
    name={nameOf(path) || path}
    detail={
      isMixed ? (
        <span role="img" aria-label={place.name}>
          <ComputerIcon place={place} size={16} />
        </span>
      ) : undefined
    }
    icon={<Sticker kind="folder" size={20} flat={false} />}
    drop={{ on: placeKey(place), path }}
    to={{ place, path }}
    {...row}
  />
)

type PlaceRowProps = {
  /** Of a favorite: takes it from them. */
  onForget?: () => void
  name: string
  detail?: ReactNode
  icon: ReactNode
  title?: string
  isInside?: boolean
  isCurrent: boolean
  drop: Spot
  /** Not known while its computer is away. */
  to: Folder | undefined
  onGo: Go
  opens: Opens
}

function PlaceRow({
  name,
  detail,
  icon,
  title,
  isInside = false,
  isCurrent,
  drop,
  to,
  onGo,
  opens,
  onForget,
}: PlaceRowProps) {
  const row = (
    <button
      type="button"
      data-part="place"
      tabIndex={-1}
      data-inside={isInside ? "" : undefined}
      title={title}
      aria-current={isCurrent ? "location" : undefined}
      onClick={(e) => to && ((isMac() ? e.metaKey : e.ctrlKey) ? opens.inTab : onGo)(to)}
      // Or a middle press would start the browser's own scrolling.
      onMouseDown={(e) => e.button === 1 && e.preventDefault()}
      onAuxClick={(e) => e.button === 1 && to && opens.inTab(to)}
      {...dropsAt(drop, "row", "click")}
    >
      {icon}
      <span>{name}</span>
      {detail && <small>{detail}</small>}
    </button>
  )
  if (!to) return row
  return (
    <ContextMenu>
      <ContextMenuTrigger render={row} />
      <DropdownMenuContent className="w-52">
        <DropdownMenuItem onClick={() => opens.inTab(to)}>Open in a new tab</DropdownMenuItem>
        {opens.beside && <DropdownMenuItem onClick={() => opens.beside?.(to)}>Open beside</DropdownMenuItem>}
        {onForget && <DropdownMenuItem onClick={onForget}>Remove from Favorites</DropdownMenuItem>}
      </DropdownMenuContent>
    </ContextMenu>
  )
}

/** Where there is no room for those beside the folder: the computer it is on with its disks, and the others to go to. */
export function ComputerMenu({
  at,
  path: here,
  project,
  onGo,
}: {
  at: Place
  path: string
  /** Of the chat it is beside: the way back there. */
  project: Folder | undefined
  onGo: Go
}) {
  const places = usePlaces()
  const { data } = useQuery(placesQuery(at))
  const disks = data?.disks ?? []
  const favorites = useFavorites()
  const isThere = project && ((project.place === at && project.path === here) || project.path === homeOf(project.place))
  const back = isThere ? undefined : project
  if (places.length < 2 && disks.length === 0 && favorites.length === 0 && !back) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            data-part="computer"
            aria-label={`On ${at.name}`}
            title="Computers and disks"
          />
        }
      >
        <ComputerIcon place={at} size={20} />
        <ChevronDownIcon />
      </DropdownMenuTrigger>
      {/* As wide as the names: one of a computer stays on a line. */}
      <DropdownMenuContent align="start" className="w-auto max-w-[min(20rem,var(--available-width))] min-w-52">
        {back && (
          <>
            <DropdownMenuItem onClick={() => onGo(back)}>
              <Sticker kind="folder" size={20} flat={false} />
              <span className="min-w-0 truncate">{nameOf(back.path)}</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {favorites.map(({ place, path }) => (
          <DropdownMenuItem key={`${placeKey(place)} ${path}`} onClick={() => onGo({ place, path })}>
            <Sticker kind="folder" size={20} flat={false} />
            <span className="min-w-0 truncate">{nameOf(path) || path}</span>
          </DropdownMenuItem>
        ))}
        {favorites.length > 0 && <DropdownMenuSeparator />}
        <DropdownMenuRadioGroup value={placeKey(at)}>
          {places.map((place) => {
            const home = homeOf(place)
            return (
              <DropdownMenuRadioItem
                key={placeKey(place)}
                value={placeKey(place)}
                disabled={home === undefined}
                closeOnClick
                onClick={() => home !== undefined && onGo({ place, path: home })}
              >
                <ComputerIcon place={place} size={20} />
                <span className="min-w-0 truncate">{place.name}</span>
              </DropdownMenuRadioItem>
            )
          })}
        </DropdownMenuRadioGroup>
        {disks.length > 0 && <DropdownMenuSeparator />}
        {disks.map(({ name, path }) => (
          <DropdownMenuItem key={path} onClick={() => onGo({ place: at, path })}>
            <HardDriveIcon />
            <span className="min-w-0 truncate">{name}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The Trash of the computer that the files are on. */
const TRASH: Taker = {
  isRow: true,
  says: ({ held }) => {
    const place = placeOf(held.from)
    if (!place) return undefined
    return canBrowse(place)
      ? { says: "Move to Trash", can: true }
      : { says: `${place.name} is not connected`, can: false }
  },
  over: () => {},
  leave: () => {},
  land: ({ held }) => {
    const place = placeOf(held.from)
    if (place) void toTrash(place, held.paths).catch(tell)
  },
}

/**
 * The Trash of the computer of the folder: it opens as a folder does, and held files go into it. Where the system has
 * none that can be shown as a folder, a list says what is in it.
 */
function TrashRow({ at, onGo, opens }: { at: Spot | undefined; onGo: Go; opens: Opens }) {
  const navigator = useAppNavigator()
  const places = usePlaces()
  const from = useAtomValue(heldFromAtom)
  const place = places.find((one) => placeKey(one) === (from ?? at?.on))
  const { data } = useQuery({ ...placesQuery(place ?? places[0]!), ...(!place && { enabled: false }) })
  if (!place || !(from !== undefined || canSeeTrash(place))) return null
  const folder = data?.trash
  const to = folder === undefined ? undefined : { place, path: folder }
  return (
    <button
      type="button"
      ref={(element) => takesAt(element, TRASH)}
      data-part="place"
      data-takes="trash"
      tabIndex={-1}
      aria-current={at && placeKey(place) === at.on && isInTrash(at.path) ? "location" : undefined}
      onClick={(e) => {
        if (!canSeeTrash(place)) return
        if (to) ((isMac() ? e.metaKey : e.ctrlKey) ? opens.inTab : onGo)(to)
        else navigator.openOverlay("disk-trash", { param: placeKey(place) })
      }}
      onMouseDown={(e) => e.button === 1 && e.preventDefault()}
      onAuxClick={(e) => e.button === 1 && to && opens.inTab(to)}
    >
      <Sticker kind="trash" size={20} flat={false} />
      <span>Trash</span>
    </button>
  )
}

/** Over the files, only while some are held that can go there. */
function TrashDrop() {
  const from = useAtomValue(heldFromAtom)
  if (from === undefined || !placeOf(from)) return null
  return (
    <div ref={(element) => takesAt(element, TRASH)} data-part="trash" data-takes="trash">
      <Sticker kind="trash" size={20} flat={false} />
      Trash
    </div>
  )
}

/** There, only while files are held: the computers and the Trash, over the files, so that nothing moves away. */
export function HeldDrops() {
  const places = usePlaces()
  const isHeld = useAtomValue(isHeldAtom)
  if (!isHeld) return null
  return (
    <div data-part="drops">
      {(places.length > 1 ? places : []).map((place) => (
        <button
          key={placeKey(place)}
          type="button"
          disabled={homeOf(place) === undefined}
          {...dropsAt({ on: placeKey(place), path: "" }, "row")}
        >
          <ComputerIcon place={place} size={20} />
          {place.name}
        </button>
      ))}
      <TrashDrop />
    </div>
  )
}
