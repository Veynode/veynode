import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import type { Params } from "@veynode/protocol"
import { DialogDescription, DialogHeader, DialogSave, DialogTitle, Input, Textarea, shake, toast } from "@veynode/ui"
import { useRef } from "react"

import { AS_WRITTEN } from "../../shell/as-written"
import { usePlaces } from "../../data/node"
import { type Place, placeKey } from "../../data/nodes"
import { useAppNavigator } from "../../navigation"
import { Labeled } from "../../shell/Labeled"
import { Missing } from "../../shell/Missing"
import { usePlaceOf } from "../../shell/use-place-of"
import { useDraft } from "../../shell/use-draft"
import { useShake } from "../../shell/use-shake"
import { agentsQuery, signInParam } from "../../shell/agent-sign-in"
import { pairsOf } from "../../shell/pairs"

/** Adds a program of the person's own that is an agent, to the computer `overlay.param`. */
export const AddAgentDialog: OverlayComponent = ({ overlay, close }) => {
  const places = usePlaces()
  const { place, missing } = usePlaceOf(overlay.param)
  if (!place) return <Missing>{missing}</Missing>
  const where = places.length > 1 ? ` to ${place.isHere ? "this computer" : place.name}` : ""
  return (
    <>
      <DialogHeader>
        <DialogTitle>Add your own agent{where}</DialogTitle>
        <DialogDescription>Any program that speaks ACP, the Agent Client Protocol.</DialogDescription>
      </DialogHeader>
      <AgentForm place={place} close={close} />
    </>
  )
}

function AgentForm({ place, close }: { place: Place; close: () => void }) {
  const navigator = useAppNavigator()
  const queries = useQueryClient()
  const { now, change, drop } = useDraft(`agent ${placeKey(place)}`, { name: "", command: "", variables: "" })
  const { name, command, variables } = now
  const adding = useMutation({
    mutationFn: async (agent: Params<"agent/add">) => {
      // One of this name may be on its way out.
      await place.node.settle()
      await place.node.request("agent/add", agent)
      drop()
      return (await queries.fetchQuery(agentsQuery(place))).find((one) => one.name === agent.name)
    },
  })
  const nameField = useShake(adding.error)
  const variablesField = useRef<HTMLTextAreaElement>(null)
  const isWhole = name.trim() !== "" && command.trim() !== ""
  const add = () => {
    if (!isWhole || adding.isPending) return
    const env = pairsOf(variables)
    if (!env) {
      toast.error("Variables cannot be read", { sticker: "terminal", detail: "Write one on each line, as NAME=value" })
      return shake(variablesField.current!)
    }
    adding.mutate(
      { name: name.trim(), command: command.trim(), env },
      {
        onSuccess: (agent) => {
          if (agent?.signedIn !== false) return close()
          navigator.openOverlay("agent-sign-in", { param: signInParam(place, agent.id, "new"), replace: true })
        },
      },
    )
  }
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        add()
      }}
    >
      <Labeled label="Name">
        {(id) => (
          <Input
            {...AS_WRITTEN}
            ref={nameField}
            id={id}
            value={name}
            onChange={(e) => change({ name: e.target.value })}
          />
        )}
      </Labeled>
      <Labeled label="Command">
        {(id) => (
          <Input
            {...AS_WRITTEN}
            id={id}
            placeholder="node /path/to/bridge.js"
            value={command}
            onChange={(e) => change({ command: e.target.value })}
          />
        )}
      </Labeled>
      <Labeled label="Variables">
        {(id) => (
          <Textarea
            {...AS_WRITTEN}
            ref={variablesField}
            id={id}
            placeholder="API_KEY=…"
            value={variables}
            onChange={(e) => change({ variables: e.target.value })}
          />
        )}
      </Labeled>
      <DialogSave busy={adding.isPending} disabled={!isWhole}>
        Add
      </DialogSave>
    </form>
  )
}
