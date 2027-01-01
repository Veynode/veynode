import { useQuery } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import { Action, Actions, DialogHeader, DialogScroll, DialogTitle, SwitchAction } from "@veynode/ui"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  FolderPlusIcon,
  LayoutGridIcon,
  ListIcon,
  StarIcon,
  Trash2Icon,
} from "lucide-react"

import { nodes, usePlaces } from "../../../data/node"
import { useAppNavigator } from "../../../navigation"
import { tell } from "../../../shell/tell"
import { tabIn } from "../tab-menu"
import { aboutIn } from "./dialogs"
import { canActOn, setFavorite } from "./file-actions"
import { canSeeTrash, diskQuery, placesQuery } from "./queries"
import { useLayout } from "./shown"
import { orderBy, phoneViewOf, type Sort, SORT_NAMES, SORTS } from "./where"

const BY_LETTER = { up: "A to Z", down: "Z to A" }
const WAYS: Record<Sort, { up: string; down: string }> = {
  name: BY_LETTER,
  changed: { up: "Oldest first", down: "Newest first" },
  size: { up: "Smallest first", down: "Largest first" },
  kind: BY_LETTER,
}

/**
 * On a phone: a new folder, and how the files are shown. On a wide screen it is a menu, and the views have buttons.
 * It stays for more than one choice, as the files behind it change at once. The same order once more turns it round.
 */
export const DiskViewDialog: OverlayComponent = ({ overlay, close }) => {
  usePlaces()
  const navigator = useAppNavigator()
  const { tab, spot, place } = aboutIn(overlay.param)
  const own = nodes.of(tabIn(tab).sessionId)
  const { data } = useQuery({ ...diskQuery(place ?? own, spot.path), ...(!place && { enabled: false }) })
  const [{ view: wanted, order, foldersFirst, showsHidden }, setLayout] = useLayout(tab)
  const view = phoneViewOf(wanted)
  const isFavorite = place?.view.config.favorites.includes(spot.path) === true
  const trash = useQuery({ ...placesQuery(place ?? own), ...(!place && { enabled: false }) }).data?.trash
  const openTrash = () => {
    if (!place) return
    if (trash === undefined) return navigator.openOverlay("disk-trash", { param: spot.on, replace: true })
    const { sessionId, tabId } = tabIn(tab)
    const of = place === own ? undefined : place.device
    void own.node.request("bench/go", { sessionId, tabId, path: trash, ...(of && { of }) }).catch(tell)
    close()
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>Files</DialogTitle>
      </DialogHeader>
      <DialogScroll className="flex flex-col gap-4 *:flex-none">
        <Actions>
          <Action
            icon={<FolderPlusIcon />}
            name="New folder"
            disabled={!data || data.isKept === true}
            onClick={() => navigator.openOverlay("disk-folder", { param: overlay.param, replace: true })}
          />
          {place && canActOn(place) && (
            <Action
              icon={<StarIcon />}
              name={isFavorite ? "Remove from Favorites" : "Add to Favorites"}
              onClick={() => {
                setFavorite(place, spot.path, !isFavorite)
                close()
              }}
            />
          )}
          {place && canSeeTrash(place) && <Action icon={<Trash2Icon />} name="Trash" onClick={openTrash} />}
        </Actions>
        <Actions>
          {(["icons", "list"] as const).map((one) => (
            <Action
              key={one}
              icon={one === "icons" ? <LayoutGridIcon /> : <ListIcon />}
              name={one === "icons" ? "Icons" : "List"}
              chosen={view === one}
              onClick={() => view !== one && setLayout({ view: one })}
            />
          ))}
        </Actions>
        <section>
          <h3 className="pb-2 text-xs text-muted-foreground">Sort by</h3>
          <Actions>
            {SORTS.map((one) => (
              <Action
                key={one}
                name={SORT_NAMES[one]}
                detail={
                  order.by === one && (
                    <span className="flex items-center gap-1">
                      {order.down ? <ArrowDownIcon className="size-4" /> : <ArrowUpIcon className="size-4" />}
                      {WAYS[one][order.down ? "down" : "up"]}
                    </span>
                  )
                }
                chosen={order.by === one}
                onClick={() => setLayout({ order: orderBy(order, one) })}
              />
            ))}
          </Actions>
        </section>
        <Actions>
          <SwitchAction
            name="Folders first"
            checked={foldersFirst}
            onChange={(foldersFirst) => setLayout({ foldersFirst })}
          />
          <SwitchAction
            name="Hidden files"
            checked={showsHidden}
            onChange={(showsHidden) => setLayout({ showsHidden })}
          />
        </Actions>
      </DialogScroll>
    </>
  )
}
