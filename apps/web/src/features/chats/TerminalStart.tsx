import { useMutation, useQuery } from "@tanstack/react-query"
import { TERMINAL_TABS_SINCE } from "@veynode/protocol"
import { Action, Actions, Spinner } from "@veynode/ui"

import type { Place } from "../../data/nodes"
import { useAppNavigator } from "../../navigation"
import { AgentIcon } from "../../shell/AgentIcon"
import { wslQuery } from "../agents/queries"
import { useSessionLink } from "../agents/session-link"
import { paramOf } from "../bench/tab-menu"
import { useGlobalHref } from "../bench/global-tabs"
import type { ChosenFolder } from "./use-folder"

/** What a terminal starts with: only its shell, that of a Linux in WSL, or an agent's own program. It is a tab among those of no chat. */
export function TerminalStart({ place, folder }: { place: Place; folder: ChosenFolder }) {
  const navigator = useAppNavigator()
  const linkTo = useSessionLink()
  const tabAt = useGlobalHref()
  const { status, agents, protocol, global } = place.view
  // One from before only knows sessions.
  const tabs = protocol >= TERMINAL_TABS_SINCE ? global?.session.id : undefined
  const distros = useQuery(wslQuery(place)).data?.distros ?? []
  const online = status === "online"
  const start = useMutation({
    mutationFn: async (what: { agent: string | undefined; wsl: string | undefined }) => {
      const start = { ...what, cwd: await folder.settled() }
      if (tabs === undefined) return linkTo((await place.node.request("terminal/create", start)).id)
      const sessionId = tabs
      return tabAt(paramOf(sessionId, await place.node.request("bench/open", { sessionId, kind: "terminal", start })))
    },
    onMutate: () => navigator.getState().stack.at(-1)?.key,
    // In place of this page: going back leads to the list. Who has gone elsewhere meanwhile stays there.
    onSuccess: (href, _params, from) => {
      if (navigator.getState().stack.at(-1)?.key === from) navigator.navigate(href, { replace: true })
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
      onClick={() => start.mutate({ agent, wsl })}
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
