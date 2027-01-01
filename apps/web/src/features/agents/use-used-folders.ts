import { useOfNodes } from "../../data/node"
import { sameList } from "../../data/by-frame"
import type { Place } from "../../data/nodes"

/** The folders that the chats of a computer work in, each once, that of the newest chat first. */
export const useUsedFolders = ({ node }: Pick<Place, "node">): string[] =>
  useOfNodes(() => [...new Set(node.view().sessions.flatMap(({ cwd, noFolder }) => (noFolder ? [] : [cwd])))], sameList)
