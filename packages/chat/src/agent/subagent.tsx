import { createContext, use } from "react"

import { TabLink } from "./tab-link"
import type { ToolItem } from "./timeline"

/**
 * Opens the tab of the subagent that a call started. Undefined where there is no such tab, such as on a computer that is
 * too old for it.
 */
export const SubagentContext = createContext<((call: string, title: string) => void) | undefined>(undefined)

/** Whether a call started a subagent: its agent says so, or else its own steps are under it. */
const isSubagent = (item: ToolItem, hasSteps: boolean): boolean => hasSteps || item.subagent === true

/** Opens the tab of the subagent. `named`: as of `TabLink`. */
export function OpenSubagent({ item, hasSteps, named }: { item: ToolItem; hasSteps: boolean; named?: boolean }) {
  const open = use(SubagentContext)
  if (!open || !isSubagent(item, hasSteps)) return null
  return <TabLink of={item.title} named={named} onOpen={() => open(item.id, item.title)} />
}
