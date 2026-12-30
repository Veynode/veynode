import { useQuery } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import { Action, Actions, DialogHeader, DialogScroll, DialogTitle, SwitchAction } from "@veynode/ui"
import { useAtom } from "jotai"
import { ArrowDownIcon, ArrowUpIcon, FolderPlusIcon, LayoutGridIcon, ListIcon } from "lucide-react"

import { nodes, useNodes } from "../../../data/node"
import { useAppNavigator } from "../../../navigation"
import { tabIn } from "../tab-menu"
import { aboutIn } from "./dialogs"
import { diskQuery } from "./queries"
import { foldersFirstAtom, orderAtom, showsHiddenAtom, viewAtom } from "./shown"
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
export const DiskViewDialog: OverlayComponent = ({ overlay }) => {
  useNodes()
  const navigator = useAppNavigator()
  const { tab, spot, place } = aboutIn(overlay.param)
  const own = nodes.of(tabIn(tab).sessionId)
  const { data } = useQuery({ ...diskQuery(place ?? own, spot.path), ...(!place && { enabled: false }) })
  const [wanted, setView] = useAtom(viewAtom)
  const [order, setOrder] = useAtom(orderAtom)
  const [foldersFirst, setFoldersFirst] = useAtom(foldersFirstAtom)
  const [showsHidden, setShowsHidden] = useAtom(showsHiddenAtom)
  const view = phoneViewOf(wanted)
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
        </Actions>
        <Actions>
          {(["icons", "list"] as const).map((one) => (
            <Action
              key={one}
              icon={one === "icons" ? <LayoutGridIcon /> : <ListIcon />}
              name={one === "icons" ? "Icons" : "List"}
              chosen={view === one}
              onClick={() => view !== one && setView(one)}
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
                onClick={() => setOrder(orderBy(order, one))}
              />
            ))}
          </Actions>
        </section>
        <Actions>
          <SwitchAction name="Folders first" checked={foldersFirst} onChange={setFoldersFirst} />
          <SwitchAction name="Hidden files" checked={showsHidden} onChange={setShowsHidden} />
        </Actions>
      </DialogScroll>
    </>
  )
}
