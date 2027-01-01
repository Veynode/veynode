import type { OverlayComponent } from "@veynode/navigation/react"
import { PINNED_APPS_SINCE } from "@veynode/protocol"
import { Action, Actions, DialogHeader, DialogTitle, Sticker, SwitchAction } from "@veynode/ui"
import { ChevronRightIcon } from "lucide-react"

import { usePlaces } from "../../../data/node"
import { type Place, placeKey } from "../../../data/nodes"
import { useAppNavigator } from "../../../navigation"
import { useOnlyControlled } from "../../../shell/account"
import { AppIcon } from "../../../shell/AppIcon"
import { tell } from "../../../shell/tell"
import { appsOf, keyOf, type Offered } from "./offered"

/** Which Apps are on the first page, on all devices of the person: each computer keeps those of its own. */
export const PinAppsDialog: OverlayComponent = () => {
  const navigator = useAppNavigator()
  const isControlled = useOnlyControlled()
  const groups = usePlaces()
    .map((place) => ({ place, apps: appsOf(place) }))
    .filter(({ apps }) => apps.length > 0)
  const end = <ChevronRightIcon className="size-4 flex-none text-muted-foreground" />
  return (
    <>
      <DialogHeader>
        <DialogTitle>Apps on this page</DialogTitle>
      </DialogHeader>
      <div className="flex min-w-0 flex-col gap-4">
        {groups.map(({ place, apps }) => (
          <section key={placeKey(place)} aria-label={place.name} className="flex flex-col gap-1.5">
            {groups.length > 1 && <h3 className="truncate px-3 text-sm text-muted-foreground">{place.name}</h3>}
            <Actions>
              {apps.map((app) => (
                <AppRow key={keyOf(app)} app={app} />
              ))}
            </Actions>
          </section>
        ))}
        <Actions>
          <Action
            icon={<Sticker kind="store" size={24} />}
            name="Get more Apps"
            end={end}
            onClick={() => navigator.openOverlay("store", { param: "apps" })}
          />
          {!isControlled && (
            <Action
              icon={<Sticker kind="laptop" size={24} />}
              name="Add a computer"
              end={end}
              onClick={() => navigator.openOverlay("computer")}
            />
          )}
        </Actions>
      </div>
    </>
  )
}

function AppRow({ app }: { app: Offered }) {
  const { place, server, title } = app
  const canPin = place.view.protocol >= PINNED_APPS_SINCE
  return (
    <SwitchAction
      icon={<AppIcon place={place} server={server} size="row" />}
      name={title}
      detail={canPin ? (title === server ? undefined : server) : `Update Veynode on ${place.name} first`}
      disabled={!canPin}
      checked={pinAt(app) >= 0}
      onChange={(is) => setPinned(app, is)}
    />
  )
}

const pinAt = ({ place, server, tool }: Offered): number =>
  place.view.config.pinnedApps.findIndex((pin) => pin.server === server && pin.tool === tool)

function setPinned(app: Offered, is: boolean): void {
  const { server, tool } = app
  const place: Place = app.place
  // What another device has changed meanwhile stays.
  const others = place.node.view().config.pinnedApps.filter((pin) => pin.server !== server || pin.tool !== tool)
  void place.node.request("config/set", { pinnedApps: is ? [...others, { server, tool }] : others }).catch(tell)
}
