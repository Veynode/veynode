import { useMutation, useQuery } from "@tanstack/react-query"
import { COMMANDS_SINCE, type ComputerPermission, type ComputerUseStatus } from "@veynode/protocol"
import { Button, Switch, SwitchAction } from "@veynode/ui"
import { AccessibilityIcon, MonitorIcon } from "lucide-react"
import type { ReactNode } from "react"

import { Disconnected } from "../../data/link"
import type { Place } from "../../data/nodes"
import { nodeMutation } from "../../data/queries"
import { windowBridge } from "../../data/web"
import { allowComputerUse, computerUseQuery } from "../../shell/computer-use"
import { Row, Rows } from "./Rows"

const NAMES: Record<ComputerPermission, string> = {
  accessibility: "Accessibility",
  screen_recording: "Screen Recording",
}
const ICONS: Record<ComputerPermission, ReactNode> = {
  accessibility: <AccessibilityIcon />,
  screen_recording: <MonitorIcon />,
}

/** Whether agents may use the apps of this computer, and what macOS still wants for that. */
export function ComputerUse({ place }: { place: Place }) {
  return (
    <>
      <Rows>
        <UseApps place={place} />
        {place.view.protocol >= COMMANDS_SINCE && <RunCommands place={place} />}
        {place.isHere && <WindowShots place={place} />}
      </Rows>
      {place.isHere && <Upgrade place={place} />}
      <Permissions place={place} />
    </>
  )
}

/** The program with the permissions stays until the person asks for the newer one, which macOS asks about again. */
function Upgrade({ place }: { place: Place }) {
  const { data: status, refetch } = useQuery(computerUseQuery(place))
  const upgrade = useMutation(nodeMutation("computer_use/upgrade", place.node))
  if (!status?.upgrade) return null
  return (
    <Rows>
      <Row name="Live video of one window" detail="Upgrade, then allow Veynode in macOS again">
        <Button size="sm" busy={upgrade.isPending} onClick={() => upgrade.mutate({}, { onSuccess: () => refetch() })}>
          Upgrade
        </Button>
      </Row>
    </Rows>
  )
}

/** The keys are heard on this computer, while this window is open. */
function WindowShots({ place: { node, view } }: { place: Place }) {
  const set = useMutation(nodeMutation("config/set", node))
  const key = windowBridge()?.shotKeys
  if (!key) return null
  return (
    <SwitchAction
      name="Send a window to a chat"
      detail={`Press both ${key} keys in any app`}
      checked={view.config.windowShots}
      onChange={(windowShots) => set.mutate({ windowShots })}
    />
  )
}

/** For agents of chats on the other computers. Those on this one have a shell anyway. */
function RunCommands({ place: { node, view } }: { place: Place }) {
  const set = useMutation(nodeMutation("config/set", node))
  return (
    <SwitchAction
      name="Commands from other computers"
      detail="Agents there can run them here, and give work to chats"
      checked={view.config.remoteCommands}
      onChange={(remoteCommands) => set.mutate({ remoteCommands })}
    />
  )
}

function UseApps({ place }: { place: Place }) {
  const { isHere, name, node, view } = place
  const set = useMutation(nodeMutation("config/set", node))
  const { data: status, error, refetch } = useQuery(computerUseQuery(place))
  const [problem, reason] = whatIsWrong(place, status, error)
  return (
    <Row
      name="Computer use"
      detail={!problem && "Agents can use its apps, and ask first"}
      problem={problem}
      reason={reason}
    >
      {/* What waits for the connection needs no press. */}
      {error && !(error instanceof Disconnected) && (
        <Button size="sm" variant="outline" onClick={() => void refetch()}>
          Try again
        </Button>
      )}
      {status?.available !== false && (
        <Switch
          aria-label={`Agents can use ${isHere ? "this computer" : name}`}
          checked={view.config.computerUse}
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
  if (error) return ["Not checked", error.message]
  if (!status) return []
  if (!status.available)
    return [
      "Not available",
      view.hasDesktop === false
        ? "Veynode was not started in a desktop there, but on a server or over SSH."
        : "The program that does this is missing there. Installing Veynode again brings it.",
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
