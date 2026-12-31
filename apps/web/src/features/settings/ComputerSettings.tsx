import { useMutation, useQuery } from "@tanstack/react-query"
import {
  AROUND_SINCE,
  type DesktopMicrophone,
  type DiskAccess,
  PREVENT_SLEEP,
  type PreventSleep,
  type Route,
  ROUTES_SINCE,
  SUGGESTS_SINCE,
} from "@veynode/protocol"
import {
  agoOf,
  Button,
  PageRow,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SwitchAction,
  useCopy,
} from "@veynode/ui"
import { ImageIcon, PencilIcon, Trash2Icon } from "lucide-react"

import { connectionLog } from "../../data/far/connection-log"
import { HOSTED } from "../../data/hosted"
import { useNode } from "../../data/node"
import { isPlaceHeld, type Place, placeKey } from "../../data/nodes"
import { nodeMutation } from "../../data/queries"
import { useAppNavigator } from "../../navigation"
import { diskQuery } from "../../shell/disk-access"
import { microphoneQuery } from "../../shell/microphone"
import { stateOf, useWayBack } from "../../shell/reach"
import { UpdateMark } from "../../shell/UpdateMark"
import { canStart, isUnderWay, upToDate, useUpdateStep, useUpdating, wordsOf } from "../../shell/updating"
import { ComputerUse } from "./ComputerUse"
import { routeQuery, unlockQuery } from "./queries"
import { Row, RowActions, Rows } from "./Rows"
import { whyByHand } from "./updates"

/** What is set on one computer. */
export function ComputerSettings({ place }: { place: Place }) {
  const step = useUpdateStep(place)
  if (!isPlaceHeld(place)) return <Away place={place} />
  const { canPreventSleep, update } = place.view
  const showUpdateOnTop = update !== undefined && step !== undefined
  return (
    <div className="flex flex-col gap-4">
      {showUpdateOnTop && (
        <Rows>
          <Version place={place} />
        </Rows>
      )}
      <ComputerUse place={place} />
      <AroundWindow place={place} />
      <Unlock place={place} />
      <Way place={place} />
      <Rows>
        {canPreventSleep && <Sleep place={place} />}
        <Microphone place={place} />
        <Disk place={place} />
        {place.view.protocol >= SUGGESTS_SINCE && <SuggestApps place={place} />}
        {update && !update.byHand && <AutoUpdate place={place} />}
        {update && !showUpdateOnTop && <Version place={place} />}
      </Rows>
    </div>
  )
}

function Away({ place }: { place: Place }) {
  const way = useWayBack(place)
  const { step: stepOf, open } = useUpdating()
  const step = stepOf(place)
  return (
    <Rows>
      {step ? (
        <Row name={stateOf(place)} detail={wordsOf(place, step)}>
          <UpdateMark step={step} />
          {!isUnderWay(step) && (
            <Button size="sm" variant={canStart(step) ? "default" : "outline"} onClick={() => open(place)}>
              {canStart(step) ? "Update" : "Show"}
            </Button>
          )}
        </Row>
      ) : (
        <Row name={stateOf(place)}>
          {way && (
            <Button size="sm" variant="outline" onClick={way.act}>
              {way.label}
            </Button>
          )}
        </Row>
      )}
      {HOSTED && <ConnectionLog />}
    </Rows>
  )
}

const SLEEP_NAMES: Record<PreventSleep, string> = {
  never: "Never",
  working: "While agents work",
  waiting: "Working or waiting",
  always: "Always",
}

function Sleep({ place: { name, node, view } }: { place: Place }) {
  const set = useMutation(nodeMutation("config/set", node))
  return (
    <Row name="Prevent sleep">
      <Select
        value={view.config.preventSleep}
        onValueChange={(preventSleep) => preventSleep && set.mutate({ preventSleep })}
      >
        {/* The whole row opens it. */}
        <SelectTrigger
          aria-label={`Prevent sleep of ${name}`}
          className="static! after:absolute after:inset-0! after:content-['']"
        >
          <SelectValue>{(value: PreventSleep) => SLEEP_NAMES[value]}</SelectValue>
        </SelectTrigger>
        <SelectContent
          align="end"
          alignItemWithTrigger={false}
          className="w-auto max-w-(--available-width) min-w-(--anchor-width)"
        >
          {PREVENT_SLEEP.map((value) => (
            <SelectItem key={value} value={value}>
              {SLEEP_NAMES[value]}
            </SelectItem>
          ))}
          {/* As wide as the choices, and no wider. */}
          <p className="w-0 min-w-full px-2 pt-1.5 pb-1 text-xs text-muted-foreground">
            The display still turns off, and closing a laptop&apos;s lid can still put it to sleep.
          </p>
        </SelectContent>
      </Select>
    </Row>
  )
}

/** Only a Windows. Setting it up is confirmed on its own screen, which the desktop from afar cannot click. */
function Unlock({ place }: { place: Place }) {
  const { name, node, isHere } = place
  const { data: unlock, refetch } = useQuery(unlockQuery(place))
  const set = useMutation(nodeMutation("desktop/unlock", node))
  const change = (on: boolean) => set.mutate({ on }, { onSettled: () => refetch() })
  if (!unlock) return null
  const asks = isHere ? "Windows asks for an administrator" : `Someone at ${name} has to confirm it there`
  return (
    <Rows>
      <SwitchAction
        name="Unlock from other devices"
        detail={set.isPending ? asks : "Type the password on the lock screen. Needs an administrator once"}
        checked={unlock.isOn}
        onChange={change}
      />
      {unlock.isStale && (
        <Row name="Unlock service" detail={set.isPending ? asks : "From an older version of Veynode"}>
          <Button size="sm" busy={set.isPending} onClick={() => change(true)}>
            Update
          </Button>
        </Row>
      )}
    </Rows>
  )
}

const DISK: Record<DiskAccess["state"], string> = { missing: "Off", restart: "Needs a restart", allowed: "On" }

/** Only on a Mac. What it means, and the way to change it, is in its dialog. */
function Disk({ place }: { place: Place }) {
  const navigator = useAppNavigator()
  const { data: access } = useQuery(diskQuery(place))
  if (!access) return null
  return (
    <PageRow
      name="Full Disk Access"
      value={DISK[access.state]}
      onClick={() => navigator.openOverlay("disk-access", { param: placeKey(place) })}
    />
  )
}

const wordOf = (microphone: DesktopMicrophone): string =>
  "device" in microphone ? "Ready" : microphone.missing === "driver" ? "Set up" : "Needs a step"

/** Only where one speaks into it through a driver. Installing and removing that is in its dialog. */
function Microphone({ place }: { place: Place }) {
  const navigator = useAppNavigator()
  const { data: microphone } = useQuery(microphoneQuery(place))
  if (!microphone) return null
  return (
    <PageRow
      name="Microphone"
      value={wordOf(microphone)}
      onClick={() => navigator.openOverlay("microphone", { param: placeKey(place) })}
    />
  )
}

const AROUND = {
  windows: {
    icon: ["Taskbar", "Marks chats that wait, with the last ones in its menu"],
    tray: "Icon beside the clock",
  },
  mac: { icon: ["Dock", "Counts chats that wait, with the last ones in its menu"], tray: "Icon in the menu bar" },
} as const

/** What Windows or a Mac shows of Veynode outside of its window. */
function AroundWindow({ place: { node, view } }: { place: Place }) {
  const set = useMutation(nodeMutation("config/set", node))
  const { config, webEngines, hasDesktop, protocol, system } = view
  if (!(system === "windows" || system === "mac") || hasDesktop === false || protocol < AROUND_SINCE) return null
  const { icon, tray } = AROUND[system]
  return (
    <Rows>
      <SwitchAction
        name={icon[0]}
        detail={icon[1]}
        checked={config.taskbar}
        onChange={(taskbar) => set.mutate({ taskbar })}
      />
      <SwitchAction
        name={tray}
        detail="Also while the window is closed"
        checked={config.trayIcon}
        onChange={(trayIcon) => set.mutate({ trayIcon })}
      />
      {/* It comes and goes with the entry in the Start menu, or the app on a Mac. */}
      {webEngines?.own.isPlaced && (
        <SwitchAction
          name="Open in Veynode"
          detail="In the right-click menu of folders"
          checked={config.folderMenu}
          onChange={(folderMenu) => set.mutate({ folderMenu })}
        />
      )}
    </Rows>
  )
}

const ROUTES: Record<Route["by"], string> = {
  relay: "Relay",
  network: "Local network",
  cable: "Cable",
  straight: "Direct",
}
const LAST = { none: "No direct way", broken: "Direct way broke off", poor: "Direct way was slower" } as const

/** Why it is as it is. `isOffHere`: this computer uses only the relay itself. By a network or a cable there is nothing to explain. */
function whyOf({ by, last }: Route, isOffHere: boolean): string | undefined {
  if (by === "network" || by === "cable") return undefined
  if (isOffHere) return "Direct is off on this computer"
  if (!last || last.was === "quiet" || (last.was === "none" && by === "straight"))
    return by === "relay" ? "Direct while there is much to send" : undefined
  return `${LAST[last.was]} ${agoOf(Date.now() - last.ago)}`
}

/** How this computer is reached, and whether that may be without the relay. */
function Way({ place }: { place: Place }) {
  const { node, view } = place
  const set = useMutation(nodeMutation("config/set", node))
  const { data: route } = useQuery(routeQuery(place))
  const isOffHere = !useNode().config.directLines && !HOSTED
  const canSet = view.protocol >= ROUTES_SINCE
  if (!route && !canSet) return null
  const ms = route?.ms === undefined ? undefined : `${Math.max(1, Math.round(route.ms))} ms`
  return (
    <Rows>
      {route && (
        <Row
          name="Connection"
          detail={canSet && view.config.directLines ? whyOf(route, isOffHere) : undefined}
          value={[ROUTES[route.by], ms].filter(Boolean).join(" · ")}
        />
      )}
      {canSet && (
        <SwitchAction
          name="Direct connections"
          detail="Without the relay where that works"
          checked={view.config.directLines}
          onChange={(directLines) => set.mutate({ directLines })}
        />
      )}
      {HOSTED && <ConnectionLog />}
    </Rows>
  )
}

/** Only this browser knows why it lost a computer. */
function ConnectionLog() {
  const [copied, copy] = useCopy()
  return (
    <Row name="Connection log" detail="Of this browser, when a connection fails">
      <Button size="sm" variant="outline" onClick={() => void copy(connectionLog())}>
        {copied ? "Copied" : "Copy"}
      </Button>
    </Row>
  )
}

function SuggestApps({ place: { node, view } }: { place: Place }) {
  const set = useMutation(nodeMutation("config/set", node))
  return (
    <SwitchAction
      name="Suggest Apps"
      detail="Agents may name one that helps"
      checked={view.config.suggestApps}
      onChange={(suggestApps) => set.mutate({ suggestApps })}
    />
  )
}

function AutoUpdate({ place: { node, view } }: { place: Place }) {
  const set = useMutation(nodeMutation("config/set", node))
  return (
    <SwitchAction
      name="Update automatically"
      detail={view.update?.fromStore ? "Installs when idle, and ends open terminals" : "Installs when idle"}
      checked={view.config.autoUpdate}
      onChange={(autoUpdate) => set.mutate({ autoUpdate })}
    />
  )
}

function Version({ place }: { place: Place }) {
  const { step: stepOf, start, show } = useUpdating()
  const check = useMutation(nodeMutation("update/check", place.node))
  const step = stepOf(place)
  const { update } = place.view
  const byHand = update?.byHand
  return (
    <Row
      name={step ? "Update available" : "Version"}
      detail={step ? wordsOf(place, step) : check.isSuccess && update ? upToDate(update) : update?.version}
      problem={byHand && "By hand"}
      reason={byHand && whyByHand[byHand.why]}
    >
      <UpdateMark step={step} />
      {!step ? (
        <Button size="sm" variant="outline" busy={check.isPending} onClick={() => check.mutate({})}>
          Check
        </Button>
      ) : canStart(step) ? (
        <Button size="sm" onClick={() => void start([place])}>
          Update
        </Button>
      ) : (
        !isUnderWay(step) && (
          <Button size="sm" variant="outline" onClick={() => show([place])}>
            Show
          </Button>
        )
      )}
    </Row>
  )
}

/** What can be done with the computer itself. */
export function ComputerActions({ place }: { place: Place }) {
  const navigator = useAppNavigator()
  const { id, name, view } = place
  const online = view.status === "online"
  if (!online && id === undefined) return null
  return (
    <RowActions
      of={name}
      actions={[
        online && {
          name: "Rename",
          icon: <PencilIcon />,
          onClick: () => navigator.openOverlay("computer-name", { param: placeKey(place) }),
        },
        online && {
          name: "Change icon",
          icon: <ImageIcon />,
          onClick: () => navigator.openOverlay("computer-icon", { param: placeKey(place) }),
        },
        id !== undefined && {
          name: "Remove",
          icon: <Trash2Icon />,
          destructive: true,
          onClick: () => navigator.openOverlay("remove-device", { param: id }),
        },
      ]}
    />
  )
}
