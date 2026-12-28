import { useEffect, useMemo } from "react"

import { useNodes } from "../../data/node"
import { windowBridge } from "../../data/web"
import { markOf } from "./folders"
import { useOpenSession } from "./session-link"

/** So many chats the menu of the icon in the taskbar has. */
const RECENT = 5
const MOST_TITLE = 60

/** Tells the window what the taskbar or the Dock shows of the chats, those of other computers too. It draws nothing. */
export function Taskbar() {
  const { sessions } = useNodes()
  const open = useOpenSession()
  const told = useMemo(() => {
    const chats = sessions.filter(
      ({ parentSessionId, run, archivedAt }) => parentSessionId === undefined && !run && archivedAt === undefined,
    )
    const marks = chats.map((session) => markOf(session, open))
    const recent = chats
      .filter(({ agent, title }) => agent !== undefined && title !== "")
      .toSorted((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, RECENT)
    return JSON.stringify({
      waiting: marks.filter((mark) => mark === "waiting").length,
      done: marks.filter((mark) => mark === "done").length,
      recent: recent.map(({ id, title }) => ({ id, title: title.slice(0, MOST_TITLE) })),
    })
  }, [sessions, open])
  // As text: the list changes with every word, and this hardly ever.
  useEffect(() => windowBridge()?.setChats?.(JSON.parse(told)), [told])
  return null
}
