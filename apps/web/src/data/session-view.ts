import type { ComingPrompt, Timeline } from "@veynode/chat/log"
import type { SessionState } from "@veynode/protocol"

/** What is known of a session without having read it. Reading is in open-sessions.ts, which is not in the first script. */

/** One session, for its page. */
export type SessionView = {
  timeline: Timeline
  /** What the person has just sent and the timeline does not have yet (`withComing`). */
  coming: ComingPrompt[]
  state: SessionState
  /** Its log is here. Until then the page does not know whether it is empty. */
  loaded: boolean
  /** Also what was said while nobody looked: not only what was here when it was left. */
  current: boolean
  /** What was said in it can be shown: its log is here, or what this browser kept of it while its computer is away. */
  readable: boolean
  /** The last entry that was there when the node was asked for them: what is new since the last visit is history too. */
  history: number
}

export const EMPTY_STATE: SessionState = {
  starting: true,
  config: [],
  commands: [],
  usage: null,
  queue: [],
  tasks: [],
  notes: [],
  bench: { tabs: [], canReopen: false },
}
export const notLoaded: SessionView = {
  // As `emptyTimeline`, which would bring all that reads a log into the first script.
  timeline: { seq: 0, running: false, items: [] },
  coming: [],
  state: EMPTY_STATE,
  loaded: false,
  current: false,
  readable: false,
  history: 0,
}

/**
 * What an agent does is drawn some fifteen times a second, and most of what a phone has to do meanwhile is that. This
 * often will do on a page under another one, and for a reader who does not see the end: for the bar at the side, and the
 * count of what is new. So it will in a page that the browser does not show. With the draw that shows it again it is up
 * to date.
 */
export const UNSEEN_MS = 3000

/** So many ms in which the page runs. One that the phone has stopped would find all of it over when it goes on. */
export async function awake(ms: number): Promise<false> {
  for (let left = ms; left > 0; left -= 500) await new Promise((resolve) => setTimeout(resolve, 500))
  return false
}
