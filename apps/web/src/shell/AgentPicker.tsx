import { SettingButton } from "@veynode/chat"
import type { Agent } from "@veynode/protocol"
import { Picker, Sticker, useIsMobile } from "@veynode/ui"
import { ChevronDownIcon } from "lucide-react"

import { useAppNavigator } from "../navigation"
import { AgentIcon } from "./AgentIcon"
import { Thing, THING } from "./Thing"

export type AgentPickerProps = {
  agents: Agent[]
  value: Agent | Without
  /** An empty session is offered too. */
  hasSession: boolean
  onChange: (value: { agent: string } | Without) => void
  /** As a `Thing`. */
  large?: boolean
}

/** What is begun without an agent: a terminal, or a session with nothing in it yet. */
export type Without = "terminal" | "session"
const NAMES: Record<Without, string> = { terminal: "Terminal", session: "Session" }
const WithoutIcon = ({ kind, size }: { kind: Without; size: number | "row" }) => (
  <Sticker kind={kind === "terminal" ? "terminal" : "tabs"} size={size} />
)
/** No agent has such an id. */
const idOf = (kind: Without) => `:${kind}`

/** Which of a computer's agents a new chat is with, or a terminal or an empty session instead. Later the agent is in the chat's menu. */
export function AgentPicker({ agents, value, hasSession, onChange, large = false }: AgentPickerProps) {
  const navigator = useAppNavigator()
  const size = useIsMobile() ? "row" : 18
  const agent = typeof value === "string" ? undefined : value
  const kind = typeof value === "string" ? value : "terminal"
  const name = agent?.name ?? NAMES[kind]
  const id = agent?.id ?? idOf(kind)
  const others: Without[] = hasSession ? ["terminal", "session"] : ["terminal"]
  return (
    <Picker
      title="Work with"
      button={<SettingButton className="gap-1.5" aria-label={agent ? `Agent: ${name}` : name} />}
      choices={[
        ...agents.map(({ id, name }) => ({ id, name, icon: <AgentIcon agent={id} size={size} /> })),
        ...others.map((kind) => ({ id: idOf(kind), name: NAMES[kind], icon: <WithoutIcon kind={kind} size={size} /> })),
      ]}
      value={id}
      onChoose={(id) => onChange(others.find((kind) => idOf(kind) === id) ?? { agent: id })}
      more={[{ name: "More agents", onClick: () => navigator.openOverlay("store") }]}
      align="start"
      className="w-52"
    >
      {large ? (
        <Thing id={id} name={name}>
          {agent ? (
            // A mark is no object: it is on one.
            <span data-slot="thing-tile" data-sticker="">
              <AgentIcon agent={agent.id} size={56} />
            </span>
          ) : (
            <WithoutIcon kind={kind} size={THING} />
          )}
        </Thing>
      ) : (
        <>
          {agent ? <AgentIcon agent={agent.id} size={20} /> : <WithoutIcon kind={kind} size={20} />}
          <span className="truncate">{name}</span>
          <ChevronDownIcon />
        </>
      )}
    </Picker>
  )
}
