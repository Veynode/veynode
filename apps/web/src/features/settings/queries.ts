import { queryOptions } from "@tanstack/react-query"
import { DISK_SINCE, type Results } from "@veynode/protocol"

import { HOSTED } from "../../data/hosted"
import { node } from "../../data/node"
import { type Place, placeKey } from "../../data/nodes"
import { accountQuery } from "../../shell/account"

/** What makes a passkey, where one can be made: it belongs to an address, so only on a page of the gateway. */
export const addPasskeyQuery = queryOptions({
  queryKey: ["add-passkey"],
  queryFn: async () => {
    if (!HOSTED) return null
    const { addPasskey, hasPasskeys } = await import("../../data/far/passkeys")
    return hasPasskeys() ? addPasskey : null
  },
  staleTime: Infinity,
})

/** Under the account's key, so that a change of that asks for it again. */
export const providersQuery = queryOptions({
  queryKey: [...accountQuery.queryKey, "providers"],
  queryFn: () => node.request("account/providers", {}),
})

/** The sites that may know who the person is, in the browser of a computer. It may have to start for that. */
export const sitesQuery = (place: Place) =>
  queryOptions({
    queryKey: ["web-sites", place.id],
    queryFn: (): Promise<Results["web/sites"]> => place.node.request("web/sites", {}),
  })

/** Whether macOS lets the agents and terminals there at every file. The person allows it in its settings, and comes back. */
export const diskQuery = (place: Place) =>
  queryOptions({
    queryKey: ["disk", placeKey(place)],
    queryFn: () => place.node.request("disk/status", {}),
    enabled: place.view.status === "online" && place.view.protocol >= DISK_SINCE,
    refetchOnWindowFocus: true,
  })
