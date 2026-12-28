import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query"
import { MICROPHONE_SINCE } from "@veynode/protocol"

import { type Place, placeKey } from "../data/nodes"
import { nodeMutation } from "../data/queries"

/** Whether one can speak into that computer, where that needs a driver. Null: it needs none, or cannot use one. */
export const microphoneQuery = (place: Place) =>
  queryOptions({
    queryKey: ["microphone", placeKey(place)],
    queryFn: () => place.node.request("microphone/status", {}),
    enabled: place.view.status === "online" && place.view.protocol >= MICROPHONE_SINCE,
    refetchOnWindowFocus: true,
  })

/** Installs or removes the driver there. It goes on when the dialog is closed. */
export function useChangeMicrophone(place: Place) {
  const queries = useQueryClient()
  return useMutation({
    ...nodeMutation("microphone/change", place.node),
    mutationKey: ["microphone", placeKey(place)],
    onSettled: () => queries.invalidateQueries(microphoneQuery(place)),
  })
}
