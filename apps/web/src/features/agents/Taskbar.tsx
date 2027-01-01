import { useEffect } from "react"

import { nodes, useOfNodes } from "../../data/node"
import { windowBridge } from "../../data/web"
import { useOpenSession } from "./session-link"
import { taskbarChats } from "./taskbar-chats"

/** Tells the window what the taskbar or the Dock shows of the chats, those of other computers too. It draws nothing. */
export function Taskbar() {
  const open = useOpenSession()
  // As text: the list changes with every word, and this hardly ever.
  const told = useOfNodes(() => JSON.stringify(taskbarChats(nodes.view().sessions, open)))
  useEffect(() => windowBridge()?.setChats?.(JSON.parse(told)), [told])
  return null
}
