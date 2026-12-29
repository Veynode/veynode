import { SettingButton } from "@veynode/chat"
import type { Agent } from "@veynode/protocol"
import { Picker, useIsMobile } from "@veynode/ui"
import { ChevronDownIcon } from "lucide-react"

import { useAppNavigator } from "../navigation"
import { AgentIcon } from "./AgentIcon"

export type AgentPickerProps = {
  agents: Agent[]
  /** Undefined: a terminal. */
  value: Agent | undefined
  onChange: (id: string | undefined) => void
}

/** No agent has an empty id. */
const TERMINAL = ""

/** Which of a computer's agents a new chat is with, or a terminal instead. Later the agent is in the chat's menu. */
export function AgentPicker({ agents, value, onChange }: AgentPickerProps) {
  const navigator = useAppNavigator()
  const size = useIsMobile() ? "row" : 18
  const name = value?.name ?? "Terminal"
  return (
    <Picker
      title="Work with"
      button={<SettingButton className="gap-1.5" aria-label={value ? `Agent: ${name}` : name} />}
      choices={[
        ...agents.map(({ id, name }) => ({ id, name, icon: <AgentIcon agent={id} size={size} /> })),
        { id: TERMINAL, name: "Terminal", icon: <AgentIcon agent={undefined} size={size} /> },
      ]}
      value={value?.id ?? TERMINAL}
      onChoose={(id) => onChange(id === TERMINAL ? undefined : id)}
      more={[{ name: "More agents", onClick: () => navigator.openOverlay("store") }]}
      align="start"
      className="w-52"
    >
      <AgentIcon agent={value?.id} size={20} />
      <span className="truncate">{name}</span>
      <ChevronDownIcon />
    </Picker>
  )
}
