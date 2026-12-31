import { useMutation, useMutationState } from "@tanstack/react-query"
import type { RowParts } from "@veynode/chat"
import { isFullChat, type Session, type SessionConfigOption } from "@veynode/protocol"
import { useEffect, useMemo, useRef } from "react"

import { usePlace } from "../../../data/node"
import { useOfSession } from "../../../data/use-session"

type Chosen = { configId: string; value: string | boolean }

/** With what the person has chosen, in that order. What an option cannot be, as with another agent by now, is left out. */
export function withChosen(config: SessionConfigOption[], chosen: Chosen[]): SessionConfigOption[] {
  if (chosen.length === 0) return config
  return config.map((option): SessionConfigOption => {
    const value = chosen.findLast(({ configId }) => configId === option.id)?.value
    if (value === undefined || value === option.currentValue) return option
    if (option.type === "boolean") return typeof value === "boolean" ? { ...option, currentValue: value } : option
    const values = option.options.flatMap((one) => ("options" in one ? one.options : one))
    return typeof value === "string" && values.some((one) => one.value === value)
      ? { ...option, currentValue: value }
      : option
  })
}

/**
 * How an agent is set, with what was just chosen: an agent that rests has to start before it takes that. `of`: what is
 * set. When it does not take it, the old one is there again and the person is told.
 */
export function useConfigure(
  of: string,
  config: SessionConfigOption[],
  send: (configId: string, value: string | boolean) => Promise<unknown>,
) {
  const mutationKey = ["configure", of]
  const { mutate } = useMutation({
    mutationKey,
    mutationFn: ({ configId, value }: Chosen) => send(configId, value),
  })
  const chosen = useMutationState({
    filters: { mutationKey, status: "pending" },
    select: ({ state }) => state.variables as Chosen,
  })
  return {
    config: useMemo(() => withChosen(config, chosen), [config, chosen]),
    onConfigure: (configId: string, value: string | boolean) => mutate({ configId, value }),
  }
}

/** What a chat is like now, all but its talk, and what sets its agent. */
export function useSettings(sessionId: string) {
  const { node } = usePlace(sessionId)
  const told = useOfSession(sessionId, (view) => view.state)
  const { config, onConfigure } = useConfigure(sessionId, told.config, (configId, value) =>
    node.request("session/configure", { sessionId, configId, value }),
  )
  return { state: useMemo(() => ({ ...told, config }), [told, config]), onConfigure }
}

/** Has Claude Code ask the person, while it is in Auto. In a side chat that is not theirs to choose. */
export function useAskFirst(
  session: Session,
  config: SessionConfigOption[],
  onConfigure: (configId: string, value: string) => void,
): RowParts["askFirst"] {
  const mode = config.find(({ category }) => category === "mode")
  const isAuto = isFullChat(session) && mode?.type === "select" && mode.currentValue === "auto"
  const asking = isAuto
    ? mode.options.flatMap((one) => ("options" in one ? one.options : one)).find(({ value }) => value === "default")
    : undefined
  const [id, name] = [mode?.id, asking?.name]
  const choose = useRef(onConfigure)
  useEffect(() => void (choose.current = onConfigure), [onConfigure])
  return useMemo(
    () =>
      id !== undefined && name !== undefined ? { name, onChoose: () => choose.current(id, "default") } : undefined,
    [id, name],
  )
}
