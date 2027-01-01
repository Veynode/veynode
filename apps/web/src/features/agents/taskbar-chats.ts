import type { Session, TaskbarChats } from "@veynode/protocol"

import { markOf } from "./folders"

/** So many chats the menu of the icon in the taskbar has. */
const RECENT = 5
const MOST_TITLE = 60

export function taskbarChats(sessions: Session[], open?: string): TaskbarChats {
  let waiting = 0
  let done = 0
  const recent: Session[] = []
  for (const chat of sessions) {
    if (chat.parentSessionId !== undefined || chat.run || chat.archivedAt !== undefined) continue
    const mark = markOf(chat, open)
    if (mark === "waiting") waiting++
    if (mark === "done") done++
    if (chat.agent === undefined || chat.title === "") continue
    // Keep just the five most recent, in list order for equal times.
    let at = recent.length
    while (at > 0 && recent[at - 1]!.updatedAt < chat.updatedAt) at--
    if (at === RECENT) continue
    recent.splice(at, 0, chat)
    if (recent.length > RECENT) recent.pop()
  }
  return { waiting, done, recent: recent.map(({ id, title }) => ({ id, title: title.slice(0, MOST_TITLE) })) }
}
