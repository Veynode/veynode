import { useQuery } from "@tanstack/react-query"
import { Button, Notice } from "@veynode/ui"

import type { Place } from "../../data/nodes"
import { agentsQuery, lackOf, useAgentSignIn, useAgentUpdate } from "../../shell/agent-sign-in"

/** All agents are started for the answer, so it is kept for a while. */
const KEPT_MS = 5 * 60_000

/**
 * Over the composer, when the agent a chat is to begin with could not answer: before the first words are written, not
 * after.
 */
export function FirstStep({ place, agent: { id, name } }: { place: Place; agent: { id: string; name: string } }) {
  const { data } = useQuery({
    ...agentsQuery(place),
    staleTime: ({ state }) => (lackOf(state.data, id) ? 0 : KEPT_MS),
  })
  const signIn = useAgentSignIn(place)
  const { update, isUpdating } = useAgentUpdate(place, id)
  const lack = lackOf(data, id)
  if (!lack) return null
  return (
    <div data-slot="first-step">
      <Notice>
        <div data-part="words">
          <b>{lack === "update" ? `${name} needs an update` : `${name} is not signed in`}</b>
        </div>
        {lack === "update" ? (
          <Button busy={isUpdating} onClick={update}>
            Update
          </Button>
        ) : (
          <Button onClick={() => signIn(id)}>Sign in</Button>
        )}
      </Notice>
    </div>
  )
}
