import { mutationOptions, queryOptions } from "@tanstack/react-query"
import { DISK_SINCE } from "@veynode/protocol"

import { type Place, placeKey } from "../data/nodes"

/** Whether macOS lets the agents and terminals there at every file. The person allows it in its settings, and comes back. */
export const diskQuery = (place: Place) =>
  queryOptions({
    queryKey: ["disk", placeKey(place)],
    queryFn: () => place.node.request("disk/status", {}),
    enabled: place.view.status === "online" && place.view.protocol >= DISK_SINCE,
    refetchOnWindowFocus: true,
  })

const LOOK_MS = 1_000
const LATE_MS = 30_000

/** Starts Veynode there again, and is done once it is back with what was allowed. */
export const restartForDisk = mutationOptions({
  mutationFn: async ({ node }: Place) => {
    await node.request("disk/restart", {})
    const until = Date.now() + LATE_MS
    while (Date.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, LOOK_MS))
      // Without a connection for a while, which is what was asked for.
      const access = await node.request("disk/status", {}).catch(() => undefined)
      if (access?.state === "allowed") return
    }
    throw new Error("Veynode started again without Full Disk Access")
  },
  onSettled: (_done, _error, place, _context, { client }) => client.invalidateQueries(diskQuery(place)),
})
