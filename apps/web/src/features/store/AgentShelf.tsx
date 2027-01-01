import { useQuery } from "@tanstack/react-query"
import type { AgentInfo, StoreAgent } from "@veynode/protocol"
import { Button, hasWords, ROW_MARK, Spinner } from "@veynode/ui"

import { usePlaces } from "../../data/node"
import { placeKey } from "../../data/nodes"
import { useAppNavigator } from "../../navigation"
import { AgentIcon, AgentMark } from "../../shell/AgentIcon"
import { startWith } from "../../shell/new-chat"
import { NotConnected } from "../../shell/NotConnected"
import { agentsQuery } from "../../shell/agent-sign-in"
import { KnownAgentButton } from "./KnownAgentButton"
import { isKnown, makerOf } from "./known-agents"
import { storeQuery } from "./queries"
import { Line, OwnLine } from "./parts"
import { useInstallAgent } from "./use-install-agent"

/** The agents Veynode knows by itself, then those of the public registry of ACP. */
export function AgentShelf({ query }: { query: string }) {
  const places = usePlaces()
  const there = places.filter(({ view }) => view.status === "online")
  const [first] = there
  if (!first) return <NotConnected />
  return <Shelf key={placeKey(first)} place={first} isOnly={there.length === 1} query={query} />
}

type ShelfProps = { place: Parameters<typeof storeQuery>[0]; isOnly: boolean; query: string }

function Shelf({ place, isOnly, query }: ShelfProps) {
  const navigator = useAppNavigator()
  const { data, error, refetch } = useQuery(storeQuery(place))
  const { data: agents, isPending } = useQuery(agentsQuery(place))
  // The others can take seconds the first time. They come under these, so nothing moves.
  if (isPending)
    return (
      <div className="grid min-h-full place-items-center">
        <Spinner />
      </div>
    )
  const isFound = (name: string, by: string) => hasWords(`${name} ${by}`, query)
  const known = (agents ?? []).filter((agent) => isKnown(agent) && isFound(agent.name, makerOf(agent.id)))
  const isLoading = !data && !error
  const listed = (data ?? []).filter(({ name, by }) => isFound(name, by))
  return (
    <ul className="grid grid-cols-1 content-start gap-x-8 md:grid-cols-2 book:grid-cols-1">
      {/* It is also what is left when no other is found. */}
      {(query.trim() === "" || (!isLoading && known.length + listed.length === 0)) && (
        <li className="relative border-b">
          <OwnLine
            detail="Any program that speaks ACP"
            onOpen={() => navigator.openOverlay("add-agent", { param: placeKey(place) })}
          />
        </li>
      )}
      {known.map((agent) => (
        <li key={agent.id} className="relative border-b">
          <KnownLine place={place} isOnly={isOnly} agent={agent} />
        </li>
      ))}
      {listed.map((agent) => (
        <li key={agent.id} className="relative border-b">
          <ListedLine place={place} isOnly={isOnly} agent={agent} />
        </li>
      ))}
      {isLoading && (
        <li className="grid h-15 place-items-center md:col-span-full">
          <Spinner />
        </li>
      )}
      {error && (
        <li className="flex flex-col items-center gap-3 py-4 text-center text-sm text-muted-foreground max-md:text-base md:col-span-full">
          <p role="alert" className="wrap-anywhere">
            {error.message}
          </p>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            Try again
          </Button>
        </li>
      )}
    </ul>
  )
}

function KnownLine({ place, isOnly, agent }: Omit<ShelfProps, "query"> & { agent: AgentInfo }) {
  const navigator = useAppNavigator()
  const { id, name } = agent
  return (
    <Line
      icon={<AgentIcon agent={id} size="row" />}
      name={name}
      detail={makerOf(id)}
      onOpen={() => navigator.openOverlay("store-agent", { param: id })}
    >
      {isOnly && <KnownAgentButton place={place} agent={agent} className="relative" />}
    </Line>
  )
}

/** With one computer it can be installed from here; of several the person chooses in what it opens. */
function ListedLine({ place, isOnly, agent }: Omit<ShelfProps, "query"> & { agent: StoreAgent }) {
  const navigator = useAppNavigator()
  const { install, isInstalling } = useInstallAgent(place, agent)
  const { id, name, by, icon, version, installed, canInstall } = agent
  const isCurrent = installed === version
  return (
    <Line
      icon={<AgentMark icon={icon} size={ROW_MARK} />}
      name={name}
      detail={by}
      onOpen={() => navigator.openOverlay("store-agent", { param: id })}
    >
      {isOnly && isCurrent && (
        <Button
          size="sm"
          variant="outline"
          className="relative"
          aria-label={`Start a chat with ${name}`}
          onClick={() => startWith(navigator, place, id)}
        >
          Chat
        </Button>
      )}
      {isOnly && !isCurrent && !canInstall && <span className="text-sm text-muted-foreground">On its website</span>}
      {isOnly && !isCurrent && canInstall && (
        <Button
          size="sm"
          variant="outline"
          className="relative"
          aria-label={`${installed ? "Update" : "Install"} ${name}`}
          busy={isInstalling}
          onClick={install}
        >
          {installed ? "Update" : "Install"}
        </Button>
      )}
    </Line>
  )
}
