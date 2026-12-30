import { useMutation } from "@tanstack/react-query"
import { GIT_PACKAGE_SINCE, type McpServerInfo, SERVERS_ELSEWHERE_SINCE } from "@veynode/protocol"
import { Button, Spinner, Sticker, Switch } from "@veynode/ui"
import { useAtom } from "jotai"
import { MicIcon, MicOffIcon, PencilIcon, RefreshCwIcon, StoreIcon, Trash2Icon } from "lucide-react"

import { useNodes } from "../../data/node"
import { type Place, placeKey } from "../../data/nodes"
import { nodeMutation } from "../../data/queries"
import { useAppNavigator } from "../../navigation"
import { useOnlyControlled } from "../../shell/account"
import { AppIcon } from "../../shell/AppIcon"
import { appMicrophonesAtom, microphoneKey } from "../../shell/app-microphones"
import { useServerSignIn, whyNoSignIn } from "../../shell/server-sign-in"
import { takeAway } from "../../shell/take-away"
import { AddTo, PerComputer } from "./PerComputer"
import { Row, RowActions, Rows } from "./Rows"

/** The MCP servers of each computer: Git, which is there until it is removed, and those the person added. */
export const ServerList = () => (
  <PerComputer
    action={(place) => <AddTo place={place} overlay="server" label={`Add an MCP server to ${place.name}`} />}
  >
    {(place) => (
      <Rows>
        {place.view.config.git && <Git place={place} />}
        {place.view.servers.map((server) => (
          <Server key={server.name} place={place} server={server} />
        ))}
      </Rows>
    )}
  </PerComputer>
)

/** Beside the page's title. The Marketplace has the way to one's own too. */
export function OpenApps() {
  const navigator = useAppNavigator()
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Get more Apps"
      title="Get more Apps"
      onClick={() => navigator.openOverlay("store", { param: "apps" })}
    >
      <StoreIcon />
    </Button>
  )
}

/** No agent uses it, so there is nothing to switch off. The Marketplace has it for whoever wants it again. */
function Git({ place }: { place: Place }) {
  const { config, ownApps, protocol } = place.view
  const { git } = ownApps
  const set = useMutation(nodeMutation("config/set", place.node))
  const update = useMutation(nodeMutation("own_app/update", place.node))
  const newest = git.is === "ready" ? git.newest : undefined
  return (
    <Row
      icon={<Sticker kind="git" size="row" />}
      name="Git"
      value={git.is === "coming" && <Spinner className="size-3.5" />}
      problem={git.is === "failed" && "Not installed"}
      reason={git.is === "failed" && git.error}
    >
      {newest !== undefined && (
        <Button
          size="sm"
          variant="outline"
          aria-label={`Update Git to ${newest}`}
          title={`Update to ${newest}`}
          busy={update.isPending}
          onClick={() => update.mutate({ app: "git" })}
        >
          Update
        </Button>
      )}
      <RowActions
        of="Git"
        wide={protocol >= GIT_PACKAGE_SINCE}
        actions={[
          protocol >= GIT_PACKAGE_SINCE && {
            name: "Update automatically",
            // Without that of Veynode nothing is updated by itself.
            disabled: !config.autoUpdate,
            checked: config.autoUpdate && config.gitAutoUpdate,
            onChange: (gitAutoUpdate) => set.mutate({ gitAutoUpdate }),
          },
          {
            name: "Remove",
            icon: <Trash2Icon />,
            destructive: true,
            onClick: () => takeAway("own", "git", "Git", place.node),
          },
        ]}
      />
    </Row>
  )
}

function Server({ place, server }: { place: Place; server: McpServerInfo }) {
  const { node } = place
  const { name, target, status, error, switchedOff = false, shared = false } = server
  const navigator = useAppNavigator()
  const connect = useMutation(nodeMutation("server/connect", node))
  const set = useMutation(nodeMutation("server/switch", node))
  const share = useMutation(nodeMutation("server/share", node))
  // One that is only controlled uses none. It hears of no others itself, and they use it all the same.
  const isControlled = useOnlyControlled()
  const isUsed = useNodes().places.some((one) => one !== place && !one.isControlled)
  const hasOthers = (isUsed || isControlled) && place.view.protocol >= SERVERS_ELSEWHERE_SINCE
  const { signIn, isPending } = useServerSignIn(place)
  const [microphones, setMicrophones] = useAtom(appMicrophonesAtom)
  const key = microphoneKey(place, name)
  const mayListen = microphones[key]
  const wantsSignIn = status === "sign_in" && !switchedOff
  const whyNot = wantsSignIn ? whyNoSignIn(place) : undefined
  const uses = [
    ...(shared && hasOthers ? ["Open to other computers"] : []),
    ...(mayListen ? ["May use the microphone"] : []),
  ]
  const [problem, reason] =
    status === "failed" ? ["Not working", error] : whyNot !== undefined ? ["Not signed in", whyNot] : []
  return (
    <Row
      icon={<AppIcon place={place} server={name} size="row" />}
      name={<span title={target}>{name}</span>}
      detail={uses.join(" · ")}
      value={status === "connecting" && <Spinner className="size-3.5" />}
      problem={problem}
      reason={reason}
    >
      {wantsSignIn && whyNot === undefined && (
        <Button
          size="sm"
          variant="outline"
          aria-label={`Sign in to ${name}`}
          busy={isPending}
          onClick={() => signIn(server)}
        >
          Sign in
        </Button>
      )}
      <Switch
        aria-label={`Agents can use ${name}`}
        checked={!switchedOff}
        onCheckedChange={(on) => set.mutate({ name, on })}
      />
      <RowActions
        of={name}
        wide={hasOthers}
        actions={[
          hasOthers && {
            name: "Open to agents on other computers",
            checked: shared,
            onChange: (on) => share.mutate({ name, on }),
          },
          {
            name: "Edit",
            icon: <PencilIcon />,
            onClick: () => navigator.openOverlay("server-edit", { param: `${placeKey(place)} ${name}` }),
          },
          !switchedOff && { name: "Connect again", icon: <RefreshCwIcon />, onClick: () => connect.mutate({ name }) },
          mayListen !== undefined && {
            name: mayListen ? "Block microphone" : "Allow microphone",
            icon: mayListen ? <MicOffIcon /> : <MicIcon />,
            onClick: () => setMicrophones({ ...microphones, [key]: !mayListen }),
          },
          {
            name: "Remove from all agents",
            icon: <Trash2Icon />,
            destructive: true,
            onClick: () => takeAway("server", name, name, node),
          },
        ]}
      />
    </Row>
  )
}
