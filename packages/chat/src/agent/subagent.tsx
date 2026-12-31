import { PanelRightIcon } from "lucide-react"
import { createContext, use } from "react"

import type { ToolItem } from "./timeline"

/**
 * Opens the tab of the subagent that a call started. Undefined where there is no such tab, such as on a computer that is
 * too old for it.
 */
export const SubagentContext = createContext<((call: string, title: string) => void) | undefined>(undefined)

/** Whether a call started a subagent: its agent says so, or else its own steps are under it. */
const isSubagent = (item: ToolItem, hasSteps: boolean): boolean => hasSteps || item.subagent === true

/** A quiet button that opens the tab of the subagent. Beside a line it is no higher than that; `named`: it says what it does. */
export function OpenSubagent({ item, hasSteps, named }: { item: ToolItem; hasSteps: boolean; named?: boolean }) {
  const open = use(SubagentContext)
  if (!open || !isSubagent(item, hasSteps)) return null
  return (
    <button
      type="button"
      data-slot="open-subagent"
      data-named={named ? "" : undefined}
      aria-label={named ? undefined : `Open ${item.title} in a tab`}
      title={named ? undefined : "Open in a tab"}
      onClick={() => open(item.id, item.title)}
    >
      <PanelRightIcon className="size-3.5" />
      {named && "Open in a tab"}
    </button>
  )
}
