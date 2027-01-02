import { nodes } from "../../../data/node"
import { takesPins } from "../../agents/use-pin"

/** The others are pinned in the list of chats. */
const CHATS = 5

/** The latest chats that are not pinned, as what offers them opens: no line of it moves meanwhile. */
export const latestChats = () =>
  nodes
    .view()
    .sessions.filter(
      ({ id, pinnedAt, archivedAt, parentSessionId }) =>
        pinnedAt === undefined && archivedAt === undefined && parentSessionId === undefined && takesPins(nodes.of(id)),
    )
    .slice(0, CHATS)
