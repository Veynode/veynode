import { useMutation, useQuery } from "@tanstack/react-query"
import { Action, Actions, Spinner } from "@veynode/ui"

import type { Place } from "../../data/nodes"
import { nodeMutation } from "../../data/queries"
import { useAppNavigator } from "../../navigation"
import { AgentIcon } from "../../shell/AgentIcon"
import { wslQuery } from "../agents/queries"
import { useSessionLink } from "../agents/session-link"

/** What a terminal starts with: only its shell, that of a Linux in WSL, or an agent's own program. */
export function TerminalStart({ place, cwd }: { place: Place; cwd: string | undefined }) {
  const navigator = useAppNavigator()
  const linkTo = useSessionLink()
  const { status, agents } = place.view
  const distros = useQuery(wslQuery(place)).data?.distros ?? []
  const online = status === "online"
  const start = useMutation({
    ...nodeMutation("terminal/create", place.node),
    onMutate: () => navigator.getState().stack.at(-1)?.key,
    // In place of this page: going back leads to the list. Who has gone elsewhere meanwhile stays there.
    onSuccess: ({ id }, _params, from) => {
      if (navigator.getState().stack.at(-1)?.key === from) navigator.navigate(linkTo(id), { replace: true })
    },
  })
  const isStarting = (agent?: string, wsl?: string) =>
    start.isPending && start.variables.agent === agent && start.variables.wsl === wsl
  const row = (name: string, agent?: string, wsl?: string) => (
    <Action
      key={`${agent} ${wsl}`}
      icon={isStarting(agent, wsl) ? <Spinner /> : <AgentIcon agent={agent} size="row" />}
      name={name}
      disabled={!online || start.isPending}
      onClick={() => start.mutate({ agent, cwd, wsl })}
    />
  )
  return (
    <Actions>
      {row("Shell")}
      {distros.map((distro) => row(distro, undefined, distro))}
      {agents.flatMap(({ id, name, inTerminal }) => (inTerminal ? [row(name, id)] : []))}
    </Actions>
  )
}
