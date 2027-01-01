import { type BackgroundTask, type BenchTab, canRun, type Localhost, type Session } from "@veynode/protocol"

import { sessionIn } from "../data/node-view"
import { nodes, useOfNodes } from "../data/node"
import { isPlaceHeld, type LivePlace, type Place } from "../data/nodes"

/** What runs beside one chat, with its side chats, or among the tabs that belong to none. */
export type RunningGroup = {
  /** The id of the chat, or of the session that has the tabs of none. */
  id: string
  place: Place
  /** Undefined: these belong to no chat. */
  session: Session | undefined
  /** With the session each is of: a side chat has tasks of its own. */
  tasks: { sessionId: string; task: BackgroundTask }[]
  tabs: { sessionId: string; tab: BenchTab }[]
  /** Its pages that are open in the browser of the computer the person sits at. */
  pages: Localhost[]
}

/** Whether one of the computers says what runs there. */
export const hasRunning = (places: LivePlace[]) => places.some(({ view }) => view.running !== undefined)

/**
 * What runs on all computers that are there: the tabs that belong to no chat first, then by chat, the newest first.
 * `here`: the computer the person sits at, with what a browser there has of the others, also while these are away.
 */
export function runningOn(places: LivePlace[], here?: Place): RunningGroup[] {
  const alone: RunningGroup[] = []
  const byChat = new Map<string, RunningGroup>()
  for (const place of places) {
    const { running, global, sessions, sides } = place.view
    if (!running || !isPlaceHeld(place)) continue
    const open = global?.bench.tabs.filter(canRun) ?? []
    if (global && open.length > 0) {
      const { id } = global.session
      alone.push({
        id,
        place,
        session: undefined,
        tasks: [],
        pages: [],
        tabs: open.map((tab) => ({ sessionId: id, tab })),
      })
    }
    const find = (id: string | undefined) => sessionIn(sessions, id) ?? sessionIn(sides, id)
    for (const { sessionId, tasks, tabs } of running) {
      const own = find(sessionId)
      // It is gone, or is being taken away.
      if (!own || tasks.length + tabs.length === 0) continue
      const session = find(own.parentSessionId) ?? own
      const group = byChat.get(session.id) ?? { id: session.id, place, session, tasks: [], tabs: [], pages: [] }
      group.tasks.push(...tasks.map((task) => ({ sessionId, task })))
      group.tabs.push(...tabs.map((tab) => ({ sessionId, tab })))
      byChat.set(session.id, group)
    }
  }
  for (const page of here?.view.localhosts ?? []) {
    const place =
      places.find(({ device }) => device === page.computer) ?? places.find(({ node }) => node === here!.node)
    if (!place) continue
    const { sessions, sides, global } = place.view
    const own = sessionIn(sessions, page.sessionId) ?? sessionIn(sides, page.sessionId)
    const session = sessionIn(sessions, own?.parentSessionId) ?? own
    const id = session?.id ?? global?.session.id ?? page.computer
    let group = session ? byChat.get(id) : alone.find((one) => one.id === id)
    if (!group) {
      group = { id, place, session, tasks: [], tabs: [], pages: [] }
      if (session) byChat.set(id, group)
      else alone.push(group)
    }
    group.pages.push(page)
  }
  return [...alone, ...[...byChat.values()].toSorted((a, b) => b.session!.createdAt - a.session!.createdAt)]
}

/** Only what works by itself: tabs are open, and those of no chat have a count of their own. */
export const countRunning = (groups: RunningGroup[]): number => groups.reduce((sum, { tasks }) => sum + tasks.length, 0)

const countNow = () => countRunning(runningOn(nodes.view().live))
/** The same on all computers. Draws again only when the count is another. */
export const useRunningCount = (): number => useOfNodes(countNow)
