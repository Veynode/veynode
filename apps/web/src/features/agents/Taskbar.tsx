import { useEffect, useMemo } from "react"

import { useNodes } from "../../data/node"
import { windowBridge } from "../../data/web"
import { useOpenSession } from "./session-link"
import { taskbarChats } from "./taskbar-chats"

/** Tells the window what the taskbar or the Dock shows of the chats, those of other computers too. It draws nothing. */
export function Taskbar() {
  const { sessions } = useNodes()
  const open = useOpenSession()
  const told = useMemo(() => JSON.stringify(taskbarChats(sessions, open)), [sessions, open])
  // As text: the list changes with every word, and this hardly ever.
  useEffect(() => windowBridge()?.setChats?.(JSON.parse(told)), [told])
  return null
}
