import type { Session } from "@veynode/protocol"

import { folderName, NO_FOLDER } from "./folder-name"
import { endOf, type Folder } from "./folders"

/** The key of the chats that are pinned, which are together as those of a folder are. */
export const PINNED = "pinned"

/** Those that are pinned, with what they began in the same folder. `under`: as in the folder. */
export const pinnedOf = (inside: Session[], under: ReadonlyMap<string, string>): Set<string> => {
  const own = new Set<string>()
  for (const { id, pinnedAt } of inside) if (pinnedAt !== undefined) own.add(id)
  if (!own.size || !under.size) return own
  const pinned = new Set<string>()
  for (const { id } of inside) if (own.has(id) || own.has(under.get(id) ?? "")) pinned.add(id)
  return pinned
}

/** When a chat came into its list: it is behind those that came later. A pinned one stays where it is when it works. */
export const cameAt = (key: string, session: Session): number =>
  (key === PINNED ? session.pinnedAt : undefined) ?? endOf(session)

/**
 * The same for all in a list. One that asks brings the chat along that it is `under`, where it may be out of sight.
 * `held`: when those came that are not to move now. What is pinned moves only by the person.
 */
export function comingsOf(
  key: string,
  inside: Session[],
  under: ReadonlyMap<string, string>,
  held?: ReadonlyMap<string, number>,
): Map<string, number> {
  const came = new Map<string, number>()
  for (const one of inside) came.set(one.id, cameAt(key, one))
  if (key === PINNED) return came
  if (under.size)
    for (const { id, askedAt = 0 } of inside) {
      const top = under.get(id)
      if (top !== undefined) came.set(top, Math.max(came.get(top) ?? 0, askedAt))
    }
  if (held) for (const id of came.keys()) if (held.has(id)) came.set(id, held.get(id)!)
  return came
}

export const nameOf = ({ key, inside: [first] }: Folder): string =>
  key === PINNED ? "Pinned" : first!.noFolder ? NO_FOLDER : folderName(first!.cwd)
