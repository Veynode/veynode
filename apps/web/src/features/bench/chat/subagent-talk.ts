import { emptyTimeline, extend, type Timeline, type TimelineItem, waits } from "@veynode/chat/log"
import type { SessionEvent, SubagentTalk } from "@veynode/protocol"

/** What a page has of a subagent's talk: its parts put together, and the timeline of them. */
export type Kept = {
  talk: SubagentTalk
  timeline: Timeline
  /** It is over, and was asked once more after that: nothing more comes. */
  settled: boolean
}

/** Before the first event of a part nothing is known but that there is more: see `Earlier`. */
function built({ events, earlier }: SubagentTalk): Timeline {
  const first = events[0]
  // `extend` leaves out what it has already, so it begins just before the first one.
  const start: Timeline = {
    ...emptyTimeline,
    seq: (first?.seq ?? 0) - 1,
    ...(earlier !== undefined && first && { earlier: { seq: first.seq, at: first.at, running: false } }),
  }
  return extend(start, events)
}

const isSame = (a: SubagentTalk, b: SubagentTalk) => {
  const { events: _, ...one } = a
  const { events: __, ...two } = b
  return a.events === b.events && JSON.stringify(one) === JSON.stringify(two)
}

/**
 * What takes the place of what was there. A node also begins anew when too much came at once: where that reaches back
 * into the same talk, what was before it stays, and so does the reader's place.
 */
function anew(had: SubagentTalk, answer: SubagentTalk): SubagentTalk {
  const { anew: _, ...came } = answer
  const first = came.events[0]
  const at = first ? had.events.findIndex(({ seq }) => seq === first.seq) : -1
  if (at < 0 || JSON.stringify(had.events[at]) !== JSON.stringify(first)) return came
  return { ...came, events: [...had.events.slice(0, at), ...came.events], earlier: had.earlier }
}

/**
 * With an answer in it. `after`: of what came since, or the last part where nothing was here. `before`: of the part
 * before. What brought nothing gives back the same object.
 */
export function grow(had: Kept | undefined, came: SubagentTalk, way: "after" | "before"): Kept {
  const over = came.state !== "running"
  if (!had) return { talk: came, timeline: built(came), settled: over }
  if (came.anew) {
    const talk = anew(had.talk, came)
    return { talk, timeline: built(talk), settled: over }
  }
  if (way === "before") {
    const first = had.talk.events[0]?.seq ?? Number.POSITIVE_INFINITY
    const events = [...came.events.filter(({ seq }) => seq < first), ...had.talk.events]
    const talk = { ...had.talk, events, earlier: came.earlier }
    return { ...had, talk, timeline: built(talk) }
  }
  const last = had.talk.events.at(-1)?.seq ?? Number.NEGATIVE_INFINITY
  const fresh = came.events.filter(({ seq }) => seq > last)
  const { anew: _, ...said } = came
  const talk: SubagentTalk = {
    ...said,
    events: fresh.length === 0 ? had.talk.events : [...had.talk.events, ...fresh],
    next: came.next ?? had.talk.next,
    // Only the part that was asked for before says where the one before that is.
    earlier: had.talk.earlier,
  }
  const settled = over && had.talk.state !== "running"
  if (settled === had.settled && isSame(talk, had.talk)) return had
  // What is new goes on from what is there, whose items stay as they are.
  const timeline =
    fresh.length === 0 ? had.timeline : had.talk.events.length === 0 ? built(talk) : extend(had.timeline, fresh)
  return { talk, timeline, settled }
}

const prompt = (seq: number, at: number, text: string) => {
  const [item] = extend({ ...emptyTimeline, seq: -1 }, [
    { type: "prompt", seq, at, content: [{ type: "text", text }] } as SessionEvent,
  ]).items
  return item?.kind === "prompt" ? { ...item, fixed: true as const } : undefined
}

/**
 * The timeline as it is drawn: what the subagent was asked stands at its beginning, and once it is over nothing runs
 * in it any more.
 */
export function drawn({ talk, timeline }: Kept): Timeline {
  const { state, asked, earlier, startedAt, endedAt } = talk
  const running = state === "running"
  let shown: Timeline = running
    ? { ...timeline, running }
    : extend(timeline, [
        { type: "turn_end", seq: timeline.seq + 1, at: endedAt ?? timeline.at ?? 0, stopReason: "end_turn" },
      ])
  // Claude keeps what it thought to itself: a line that opens to nothing is left out.
  if (shown.items.some(isEmptyThought)) shown = { ...shown, items: shown.items.filter((item) => !isEmptyThought(item)) }
  // Only at the beginning of all of it. The first part may bring it itself, or else the node only says it.
  if (earlier === undefined) {
    const first = shown.items[0]
    const mark = { asked: true as const }
    if (first?.kind === "prompt") shown = { ...shown, items: shown.items.with(0, { ...first, ...mark }) }
    else if (asked) {
      const made = prompt(0, startedAt ?? talk.events[0]?.at ?? 0, asked)
      if (made) shown = { ...shown, items: [{ ...made, ...mark }, ...shown.items] }
    }
  }
  return shown
}

const isEmptyThought = (item: TimelineItem) => item.kind === "thought" && item.text.trim() === ""

/** Whether `call` started this item, or what started it. */
function isUnder(item: TimelineItem, call: string, byId: Map<string, TimelineItem>): boolean {
  for (let up = item.parent; up !== undefined; up = byId.get(up)?.parent) if (up === call) return true
  return false
}

/**
 * With what waits for the person: a question of the subagent's is not in its own talk, but in the session's log under
 * its call. `call`: that one. Without it, as for an agent of a workflow, only what is about a call that is here.
 */
export function withAsks(shown: Timeline, session: Timeline, call: string | undefined): Timeline {
  const theirs = [...session.items, ...(session.cut ?? [])].filter(waits)
  if (theirs.length === 0) return shown
  const byId = new Map(session.items.map((item) => [item.id, item]))
  let items = shown.items
  for (const one of theirs) {
    const own = (id: string) => items.findIndex((item) => item.id === id)
    const under = call !== undefined && isUnder(one, call, byId)
    if (one.kind === "tool") {
      const at = own(one.id)
      const here = items[at]
      if (here?.kind === "tool") items = items.with(at, { ...here, ask: one.ask, card: one.card, status: "running" })
      else if (under) items = [...items, { ...one, parent: one.parent === call ? undefined : one.parent }]
    } else if (one.kind === "question" && one.toolCallId !== undefined) {
      const asking = byId.get(one.toolCallId)
      if (own(one.toolCallId) >= 0 || (call !== undefined && asking && isUnder(asking, call, byId)))
        items = [...items, { ...one, parent: undefined }]
    }
  }
  return items === shown.items ? shown : { ...shown, items }
}
