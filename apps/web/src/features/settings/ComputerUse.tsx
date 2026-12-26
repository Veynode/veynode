import { useMutation, useQuery } from "@tanstack/react-query"
import type { ComputerPermission, ComputerUseStatus } from "@veynode/protocol"
import { Button, Spinner, Switch } from "@veynode/ui"
import { AccessibilityIcon, CommandIcon, KeyboardIcon, MonitorIcon } from "lucide-react"
import type { ReactNode } from "react"

import { useNodes } from "../../data/node"
import { type Place, placeKey } from "../../data/nodes"
import { nodeMutation } from "../../data/queries"
import { windowBridge } from "../../data/web"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { stateOf } from "../../shell/reach"
import { allowComputerUse, computerUseQuery } from "../../shell/computer-use"
import { Row, Rows } from "./Rows"
import { otherVersion } from "./updates"

const NAMES: Record<ComputerPermission, string> = {
  accessibility: "Accessibility",
  screen_recording: "Screen Recording",
}
const ICONS: Record<ComputerPermission, ReactNode> = {
  accessibility: <AccessibilityIcon />,
  screen_recording: <MonitorIcon />,
}

/** On which computers agents may use the apps, and what macOS still wants for that. */
export function ComputerUse() {
  const { places } = useNodes()
  return (
    <div className="flex flex-col gap-4">
      <Rows>
        {places.map((place) => (
          <ComputerRow key={placeKey(place)} place={place} />
        ))}
      </Rows>
      <p className="px-3 text-sm text-muted-foreground">
        Agents can use the apps of every computer where this is on, also from another one. They ask in their chat first,
        for each computer, and again before they open an app or move the mouse. In Veynode itself they can only look. On
        each computer one chat does at a time.
      </p>
      <WindowShots />
      {places.map((place) => (
        <Permissions key={placeKey(place)} place={place} />
      ))}
    </div>
  )
}

/** The keys are heard on this computer, while this window is open. */
function WindowShots() {
  const here = useNodes().places.find(({ isHere }) => isHere)
  const set = useMutation(nodeMutation("config/set", here?.node))
  const key = windowBridge()?.shotKeys
  if (!here || !key) return null
  return (
    <Rows>
      <Row
        icon={key === "⌘" ? <CommandIcon /> : <KeyboardIcon />}
        name="Send a window to a chat"
        detail={`Press both ${key} keys in any app`}
      >
        <Switch
          aria-label={`Both ${key === "⌘" ? "Command" : key} keys send a window to a chat`}
          checked={here.view.config.windowShots}
          onCheckedChange={(windowShots) => set.mutate({ windowShots })}
        />
      </Row>
    </Rows>
  )
}

function ComputerRow({ place }: { place: Place }) {
  const { isHere, name, node, view } = place
  const set = useMutation(nodeMutation("config/set", node))
  const { data: status, error } = useQuery(computerUseQuery(place))
  const online = view.status === "online"
  const isOn = view.config.computerUse
  const [problem, reason] = whatIsWrong(place, status, error)
  return (
    <Row
      icon={<ComputerIcon place={place} size="row" />}
      name={name}
      detail={stateOf(place)}
      value={online && !status && !error && <Spinner className="size-3.5" />}
      problem={problem}
      reason={reason}
    >
      {online && status?.available !== false && (
        <Switch
          aria-label={`Agents can use ${isHere ? "this computer" : name}`}
          checked={isOn}
          onCheckedChange={(computerUse) => set.mutate({ computerUse })}
        />
      )}
    </Row>
  )
}

/** In two words, and why. */
function whatIsWrong(
  place: Place,
  status: ComputerUseStatus | undefined,
  error: Error | null,
): [problem: string, reason: string] | [] {
  const { view } = place
  const other = otherVersion(place)
  if (other) return [other.problem, other.reason]
  if (view.status !== "online") return []
  if (error) return ["Not checked", error.message]
  if (!status) return []
  if (!status.available)
    return [
      "Not available",
      view.hasDesktop === false
        ? "Veynode was not started in a desktop there, but on a server or over SSH."
        : "Veynode has nothing for this on this kind of computer.",
    ]
  if (!view.config.computerUse || status.missing.length === 0) return []
  return [
    "Not allowed yet",
    status.program === undefined
      ? "Veynode cannot reach the apps there. On Linux, start it in the desktop, not over SSH, and install at-spi2-core if it is missing."
      : "macOS wants you to allow it first. It is below.",
  ]
}

/** What macOS on that computer still wants. Nothing when it has it all, or when it is another system. */
function Permissions({ place }: { place: Place }) {
  const { data: status } = useQuery(computerUseQuery(place))
  const { isHere, view } = place
  if (view.status !== "online") return null
  if (!status?.available || status.missing.length === 0 || status.program === undefined) return null
  const name = isHere ? "this computer" : place.name
  return (
    <section className="flex flex-col gap-2">
      <h3 className="px-3 text-sm font-medium max-md:text-base">Allow it on {name}</h3>
      {!view.config.computerUse && (
        <p className="px-3 text-sm text-muted-foreground">
          Remote control needs this too, also while agents cannot use the apps there.
        </p>
      )}
      <Rows>
        {(["accessibility", "screen_recording"] as const).map((permission) => (
          <Row
            key={permission}
            icon={ICONS[permission]}
            name={NAMES[permission]}
            value={status.missing.includes(permission) ? "Off" : "Allowed"}
          />
        ))}
      </Rows>
      <Allow place={place} name={name} />
    </section>
  )
}

/** macOS lets nobody but the person do this. The window beside its settings says how, step by step. */
function Allow({ place, name }: { place: Place; name: string }) {
  const allow = useMutation(allowComputerUse)
  return (
    <div className="flex items-center gap-3 px-3">
      <p className="min-w-0 flex-1 text-sm text-muted-foreground">
        {place.isHere ? "A small window beside System Settings shows how." : `Someone has to click this at ${name}.`}
      </p>
      <Button size="sm" busy={allow.isPending} onClick={() => allow.mutate(place)}>
        {place.isHere ? "Allow" : "Open settings there"}
      </Button>
    </div>
  )
}
