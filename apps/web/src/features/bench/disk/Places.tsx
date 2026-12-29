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
  Trash2Icon,
} from "lucide-react"
import { type ReactNode, useEffect } from "react"

import { useNodes } from "../../../data/node"
import { isPlaceHeld, type Place, placeKey } from "../../../data/nodes"
import { ComputerIcon } from "../../../shell/ComputerIcon"
import { isMac } from "../../../shell/shortcuts"
import { tell } from "../../../shell/tell"
import { useFollowed } from "../queries"
import { dropsAt, heldFromAtom, isHeldAtom, type Taker, takesAt } from "./held"
import { canBrowse, placesQuery } from "./queries"
import { placeOf, toTrash } from "./transfer"
import { homeOf, nameOf, recentFolders, type Spot } from "./where"

const MOST_PROJECTS = 6

export type Folder = { place: Place; path: string }
type Go = (to: Folder) => void
/** A folder in another tab. `beside`: in one next to this, where there is room. */
export type Opens = { inTab: Go; beside: Go | undefined }

/** The folders chats were in last, on the computers that can show theirs. */
export function useProjects(): { place: Place; path: string }[] {
  const { places, sessions } = useNodes()
  const chats = sessions.flatMap((session: Session) => {
    const on = places.find(({ node }) => node.has(session.id))
    return on && canBrowse(on) ? [{ on, session }] : []
  })
  return recentFolders(chats, homeOf, MOST_PROJECTS).map(({ on, path }) => ({ place: on, path }))
}

/** Once opened a computer stays so, in every tab: no row moves away from under the pointer. */
const openedAtom = atom<readonly string[]>([])

/** Beside the folder: where the person may want to go, or drop something. */
export function Places({ at, onGo, opens }: { at: Spot | undefined; onGo: Go; opens: Opens }) {
  const { places } = useNodes()
  const projects = useProjects()
  const [opened, setOpened] = useAtom(openedAtom)
  const current = at?.on
  useEffect(() => {
    if (current !== undefined) setOpened((all) => (all.includes(current) ? all : [...all, current]))
  }, [current, setOpened])
  const isAt = (place: Place, path: string | undefined) => at?.on === placeKey(place) && at.path === path
  return (
    <nav data-part="places" data-scrolls="" aria-label="Places">
      {projects.length > 0 && <h2>Projects</h2>}
      {projects.map(({ place, path }) => (
        <PlaceRow
          key={`${placeKey(place)} ${path}`}
          name={nameOf(path)}
          detail={places.length > 1 ? place.name : undefined}
          icon={<Sticker kind="folder" size={20} flat={false} />}
          title={path}
          isCurrent={isAt(place, path)}
          drop={{ on: placeKey(place), path }}
          to={{ place, path }}
          onGo={onGo}
          opens={opens}
        />
      ))}
      <h2>Computers</h2>
      {places.map((place) => {
        const home = homeOf(place)
        return (
          <div key={placeKey(place)}>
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
            {opened.includes(placeKey(place)) && <Inside place={place} isAt={isAt} onGo={onGo} opens={opens} />}
          </div>
        )
      })}
      <TrashDrop />
    </nav>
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
}: {
  name: string
  detail?: string | undefined
  icon: ReactNode
  title?: string
  isInside?: boolean
  isCurrent: boolean
  drop: Spot
  /** Not known while its computer is away. */
  to: Folder | undefined
  onGo: Go
  opens: Opens
}) {
  const row = (
    <button
      type="button"
      data-part="place"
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
      </DropdownMenuContent>
    </ContextMenu>
  )
}

/** Where there is no room for those beside the folder: the computer it is on with its disks, and the others to go to. */
export function ComputerMenu({ at, onGo }: { at: Place; onGo: Go }) {
  const { places } = useNodes()
  const { data } = useQuery(placesQuery(at))
  const disks = data?.disks ?? []
  if (places.length < 2 && disks.length === 0) return null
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
      <DropdownMenuContent align="start" className="w-52">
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
                {place.name}
              </DropdownMenuRadioItem>
            )
          })}
        </DropdownMenuRadioGroup>
        {disks.length > 0 && <DropdownMenuSeparator />}
        {disks.map(({ name, path }) => (
          <DropdownMenuItem key={path} onClick={() => onGo({ place: at, path })}>
            <HardDriveIcon />
            {name}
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

/** Only while files are held that can go there: nobody can look into it from here. */
function TrashDrop() {
  const from = useAtomValue(heldFromAtom)
  if (from === undefined || !placeOf(from)) return null
  return (
    <div ref={(element) => takesAt(element, TRASH)} data-part="trash" data-takes="trash">
      <Trash2Icon aria-hidden />
      Trash
    </div>
  )
}

/** There, only while files are held: the computers and the Trash, over the files, so that nothing moves away. */
export function HeldDrops() {
  const { places } = useNodes()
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
