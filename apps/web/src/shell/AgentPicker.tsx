import { SettingButton } from "@veynode/chat"
import type { Agent } from "@veynode/protocol"
import { Picker, useIsMobile } from "@veynode/ui"
import { ChevronDownIcon } from "lucide-react"

import { useAppNavigator } from "../navigation"
import { AgentIcon } from "./AgentIcon"
import { Thing, THING } from "./Thing"

export type AgentPickerProps = {
  agents: Agent[]
  /** Undefined: a terminal. */
  value: Agent | undefined
  onChange: (id: string | undefined) => void
  /** As a `Thing`. */
  large?: boolean
}

/** No agent has an empty id. */
const TERMINAL = ""

/** Which of a computer's agents a new chat is with, or a terminal instead. Later the agent is in the chat's menu. */
export function AgentPicker({ agents, value, onChange, large = false }: AgentPickerProps) {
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
      {large ? (
        <Thing id={value?.id ?? TERMINAL} name={name}>
          {value ? (
            // A mark is no object: it is on one.
            <span data-slot="thing-tile" data-sticker="">
              <AgentIcon agent={value.id} size={56} />
            </span>
          ) : (
            <AgentIcon agent={undefined} size={THING} />
          )}
        </Thing>
      ) : (
        <>
          <AgentIcon agent={value?.id} size={20} />
          <span className="truncate">{name}</span>
          <ChevronDownIcon />
        </>
      )}
    </Picker>
  )
}
