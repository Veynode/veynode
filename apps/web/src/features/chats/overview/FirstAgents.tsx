import { useQuery } from "@tanstack/react-query"
import type { AgentInfo } from "@veynode/protocol"
import { Spinner } from "@veynode/ui"
import { PlusIcon } from "lucide-react"

import type { Place } from "../../../data/nodes"
import { useAppNavigator } from "../../../navigation"
import { AgentIcon } from "../../../shell/AgentIcon"
import { agentsQuery, lackOf, useAgentSignIn, useAgentUpdate } from "../../../shell/agent-sign-in"
import { startWith } from "../../../shell/new-chat"
import { useInstall } from "../../agents/use-install"
import "./first-computer.css"

/** Besides the one that leads to the others. */
const SHOWN = 4

/**
 * Under the computer until there is a chat, where the Apps are later: the agents it has, the ready ones first. A press
 * begins a chat, or does what is lacking for that.
 */
export function FirstAgents({ place }: { place: Place }) {
  const navigator = useAppNavigator()
  const { data: agents } = useQuery(agentsQuery(place))
  const isReady = ({ id, installed }: AgentInfo) => installed && !lackOf(agents, id)
  const rank = (agent: AgentInfo) => (isReady(agent) ? 0 : agent.installed ? 1 : 2)
  const shown = agents
    ?.filter(({ installed, installs }) => installed || installs)
    .toSorted((a, b) => rank(a) - rank(b))
    .slice(0, SHOWN)
  return (
    <ul data-slot="first-agents" aria-label="Agents" aria-busy={!shown}>
      {shown?.map((agent) => (
        <Agent key={agent.id} place={place} agent={agent} lack={lackOf(agents, agent.id)} />
      ))}
      {shown && (
        <li>
          <button type="button" aria-label="More agents" onClick={() => navigator.openOverlay("store")}>
            <div data-part="add">
              <PlusIcon aria-hidden />
            </div>
            <span>More</span>
          </button>
        </li>
      )}
    </ul>
  )
}

function Agent({ place, agent, lack }: { place: Place; agent: AgentInfo; lack: ReturnType<typeof lackOf> }) {
  const { id, name, installed } = agent
  const navigator = useAppNavigator()
  const { install, isInstalling, canInstall } = useInstall(place, agent)
  const { update, isUpdating } = useAgentUpdate(place, id)
  const signIn = useAgentSignIn(place)
  const isBusy = isInstalling || isUpdating
  const [does, act] = !installed
    ? ["Install", install]
    : lack === "update"
      ? ["Update", update]
      : lack === "signIn"
        ? ["Sign in", () => signIn(id)]
        : [undefined, () => startWith(navigator, place, id)]
  return (
    <li>
      <button type="button" disabled={isBusy || (!installed && !canInstall)} onClick={act}>
        <div data-lacks={does && !isBusy ? "" : undefined} data-opening={isBusy ? "" : undefined}>
          <AgentIcon agent={id} size={40} />
          {isBusy && <Spinner />}
        </div>
        <span>{name}</span>
        <span data-part="does">{does}</span>
      </button>
    </li>
  )
}
