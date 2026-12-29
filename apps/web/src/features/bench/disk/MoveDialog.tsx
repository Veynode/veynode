import { useQuery } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import {
  Action,
  Actions,
  ActionsRow,
  Button,
  DialogFooter,
  DialogHeader,
  DialogScroll,
  DialogTitle,
  partOf,
  Spinner,
  Sticker,
} from "@veynode/ui"
import { VirtualList } from "@veynode/virtual-list"
import { useAtomValue } from "jotai"
import { ChevronLeftIcon, ChevronRightIcon, HardDriveIcon } from "lucide-react"

import { useNodes } from "../../../data/node"
import { type Place, placeKey } from "../../../data/nodes"
import { useAppNavigator } from "../../../navigation"
import { ComputerIcon } from "../../../shell/ComputerIcon"
import { KeptFolder } from "../../../shell/KeptFolder"
import { useChosen } from "./chosen"
import { aboutIn, moveParam, movesIn } from "./dialogs"
import { useProjects } from "./Places"
import { diskQuery, placesQuery } from "./queries"
import { showsHiddenAtom } from "./shown"
import { usePut } from "./transfer"
import { childOf, goesTo, homeOf, nameOf, parentOf, thingsOf, topsOf } from "./where"

/** What is chosen in a tab goes to any folder of its computer, without being dragged: the person walks to it here. */
export const DiskMoveDialog: OverlayComponent = ({ overlay, close }) => {
  useNodes()
  const navigator = useAppNavigator()
  const { at, about } = movesIn(overlay.param)
  const { tab, spot, place } = aboutIn(about)
  const [{ names }, choose] = useChosen(tab, `${spot.on} ${spot.path}`)
  /** In its address, so that Back undoes it. */
  const goTo: Go = (path) => navigator.openOverlay("disk-move", { param: moveParam(path, about), step: true })
  const put = usePut()
  if (!place || names.length === 0)
    return (
      <DialogHeader>
        <DialogTitle>{place ? "Nothing is chosen" : "This computer is not connected"}</DialogTitle>
      </DialogHeader>
    )
  const paths = topsOf(names).map((name) => childOf(spot.path, name))
  const held = { from: spot.on, paths }
  const to = at === undefined ? undefined : { on: spot.on, path: at }
  const takes = (how: { copies?: true }) => to !== undefined && goesTo({ ...held, ...how }, to)
  const land = (how: { copies: true } | { moves: true }) => {
    if (!to) return
    close()
    choose({ names: [] })
    void put({ ...held, ...how }, to, tab)
  }
  return (
    // As high in every folder: nothing goes away from under the finger. See `FolderChoices`.
    <div className="flex min-h-0 flex-col gap-4 md:h-[min(32rem,80dvh)]">
      <DialogHeader>
        <DialogTitle className="truncate">{`Move ${thingsOf(paths)} to`}</DialogTitle>
      </DialogHeader>
      {at === undefined ? (
        <Beginnings place={place} onGo={goTo} />
      ) : (
        <Folders place={place} path={at} leftOut={paths} onGo={goTo} />
      )}
      <DialogFooter>
        <Button size="lg" variant="outline" disabled={!takes({ copies: true })} onClick={() => land({ copies: true })}>
          Copy here
        </Button>
        <Button size="lg" disabled={!takes({})} onClick={() => land({ moves: true })}>
          Move here
        </Button>
      </DialogFooter>
    </div>
  )
}

type Go = (path: string | undefined) => void

/** Where to begin: what is beside the files on a wide screen. */
function Beginnings({ place, onGo }: { place: Place; onGo: Go }) {
  const { data } = useQuery(placesQuery(place))
  const projects = useProjects().filter((one) => one.place === place)
  const home = homeOf(place) ?? data?.home
  const row = (name: string, path: string, icon = <Sticker kind="folder" size="row" />) => (
    <Action key={path} icon={icon} name={name} end={<Into />} onClick={() => onGo(path)} />
  )
  return (
    <DialogScroll data-tall="" className="flex flex-1 flex-col gap-4 *:flex-none">
      <Actions>
        {home !== undefined && row(place.name, home, <ComputerIcon place={place} size="row" />)}
        {data?.places.map(({ name, path }) => row(name, path))}
      </Actions>
      {(data?.disks.length ?? 0) > 0 && <Actions>{data?.disks.map(({ name, path }) => row(name, path, DISK))}</Actions>}
      {projects.length > 0 && <Actions>{projects.map(({ path }) => row(nameOf(path), path))}</Actions>}
    </DialogScroll>
  )
}
/** As wide as a sticker, so that the names are in one line. */
const DISK = (
  <span className="grid w-[29px] place-items-center">
    <HardDriveIcon />
  </span>
)
const Into = () => <ChevronRightIcon className="size-4 flex-none text-muted-foreground" />

function Folders({
  place,
  path,
  leftOut,
  onGo,
}: {
  place: Place
  path: string
  /** What is to move cannot go into itself. */
  leftOut: string[]
  onGo: Go
}) {
  const showsHidden = useAtomValue(showsHiddenAtom)
  const { data, error } = useQuery(diskQuery(place, path))
  const { data: places } = useQuery(placesQuery(place))
  // Over the home folder and a disk there is mostly nothing to look for: from there it goes to where one begins.
  const isBeginning = path === homeOf(place) || places?.disks.some((disk) => disk.path === path)
  const up = isBeginning ? undefined : parentOf(path)
  const folders = (data?.entries ?? []).filter(
    ({ name, folder, hidden }) => folder && (showsHidden || !hidden) && !leftOut.includes(childOf(path, name)),
  )
  return (
    <>
      <Button
        variant="ghost"
        className="-my-2 max-w-full flex-none justify-start self-start px-1.5"
        aria-label={`Back from ${nameOf(path)}`}
        onClick={() => onGo(up)}
      >
        <ChevronLeftIcon />
        <span className="truncate">{path === homeOf(place) ? place.name : nameOf(path)}</span>
      </Button>
      <DialogScroll key={`${placeKey(place)} ${path}`} data-tall="" className="flex-1">
        {folders.length > 0 ? (
          <VirtualList items={folders.map((folder, i) => ({ id: folder.name, part: partOf(i, folders.length) }))}>
            {({ id: name, part }) => (
              <ActionsRow part={part}>
                <Action
                  icon={<Sticker kind="folder" size="row" />}
                  name={name}
                  end={<Into />}
                  onClick={() => onGo(childOf(path, name))}
                />
              </ActionsRow>
            )}
          </VirtualList>
        ) : data?.isKept ? (
          <KeptFolder place={place} folder={data} asks={undefined} className="p-4" />
        ) : (
          <p className="flex justify-center py-8 text-center text-sm text-muted-foreground">
            {error ? error.message : data ? "No folders in here" : <Spinner />}
          </p>
        )}
      </DialogScroll>
    </>
  )
}
