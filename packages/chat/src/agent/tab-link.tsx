import { PanelRightIcon } from "lucide-react"
import { createContext, use } from "react"

import type { ToolItem } from "./timeline"

/** A quiet button that opens a tab. Beside a line it is no higher than that; `named`: it says what it does. */
export function TabLink({ of, named, onOpen }: { of: string; named?: boolean | undefined; onOpen: () => void }) {
  return (
    <button
      type="button"
      data-slot="tab-link"
      data-named={named ? "" : undefined}
      aria-label={named ? undefined : `Open ${of} in a tab`}
      title={named ? undefined : "Open in a tab"}
      onClick={onOpen}
    >
      <PanelRightIcon className="size-3.5" />
      {named && "Open in a tab"}
    </button>
  )
}

/** The agent's own terminals that still have a tab, by its id, and the way there. */
export type Terminals = { ids: readonly string[]; open: (tab: string) => void }

export const TerminalsContext = createContext<Terminals | undefined>(undefined)

/** To the terminal where the agent ran a command, as long as that is there. */
export function OpenTerminal({ item, named }: { item: ToolItem; named?: boolean }) {
  const terminals = use(TerminalsContext)
  const { terminal } = item
  if (terminal === undefined || !terminals?.ids.includes(terminal)) return null
  return <TabLink of={item.title} named={named} onOpen={() => terminals.open(terminal)} />
}
