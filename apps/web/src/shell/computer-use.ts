import { mutationOptions, queryOptions, useMutation } from "@tanstack/react-query"
import { useMode } from "@veynode/navigation/react"

import { isPlaceHeld, type Place, placeKey } from "../data/nodes"
import { nodeMutation } from "../data/queries"
import { COMPUTER_SETTINGS, computerParam, useAppNavigator } from "../navigation"

const LOOK_MS = 2_000

/** What that computer still wants. The person gives a permission in its system's settings, and comes back. */
export const computerUseQuery = (place: Place) =>
  queryOptions({
    queryKey: ["computer-use", placeKey(place)],
    queryFn: () => place.node.request("computer_use/status", {}),
    enabled: place.view.status === "online",
    refetchOnWindowFocus: true,
    // The person is in the system's settings now, and does not have to come back for the next step.
    refetchInterval: ({ state: { data } }) =>
      data?.program !== undefined && data.missing.length > 0 ? LOOK_MS : false,
  })

/** Leads the person through all that is missing, on that computer. */
export const allowComputerUse = mutationOptions({
  mutationFn: async (place: Place) => {
    const { missing } = await place.node.request("computer_use/status", {})
    // An older one opens only this one.
    if (missing[0]) await place.node.request("computer_use/settings", { permission: missing[0] })
  },
})

type ComputerUser = { sessionId: string; isBlocked: boolean }

/** The chats whose agents use that computer, or the one that wanted to and has no permission. They may be of another one. */
export function computerUsers(place: Place): ComputerUser[] {
  const { computerUse } = place.view
  if (!isPlaceHeld(place) || !computerUse) return []
  const { sessionId, others = [], missing } = computerUse
  return [sessionId, ...others].map((id) => ({ sessionId: id, isBlocked: missing !== undefined }))
}

/** Without a chat it ends them all. */
export function useStopComputerUse({ node: there }: Place, sessionId?: string) {
  const { mutate, isPending } = useMutation(nodeMutation("computer_use/stop", there))
  return { stop: () => mutate(sessionId === undefined ? {} : { sessionId }), isStopping: isPending }
}

/** Goes to the settings of that computer, which say how to give the permissions. */
export function useComputerUseSettings(place: Place): () => void {
  const navigator = useAppNavigator()
  const phone = useMode() === "stack"
  return () => {
    const computerId = placeKey(place)
    if (phone) navigator.to(COMPUTER_SETTINGS, { computerId })
    else navigator.openOverlay("settings", { param: computerParam(computerId) })
  }
}
