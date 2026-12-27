import { expect, test } from "bun:test"
import { emptyTimeline, extend, type Timeline } from "@veynode/chat/log"
import type { SessionEvent } from "@veynode/protocol"

import type { SessionView } from "../../data/open-sessions"
import { partsAbout } from "./parts-about"

const says = (seq: number): SessionEvent => ({
  ...{ seq, at: seq, type: "update" },
  update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: `word ${seq} ` } },
})
const edits = (seq: number): SessionEvent => ({
  ...{ seq, at: seq, type: "update" },
  update: {
    ...{ sessionUpdate: "tool_call", toolCallId: `t${seq}`, title: "Edit", kind: "edit", status: "completed" },
    content: [{ type: "diff", path: "/a", oldText: null, newText: "x" }],
  },
})
const viewOf = (timeline: Timeline, loaded = true) => ({ timeline, loaded }) as SessionView

test("words change nothing for what is about the edits of a chat, and it is known how far that is right", () => {
  const { pick, until } = partsAbout("edits")
  let timeline = extend(emptyTimeline, [says(1), edits(2)])
  const first = pick(viewOf(timeline))
  timeline = extend(timeline, [says(3), says(4)])
  expect(pick(viewOf(timeline))).toBe(first)
  expect(until.get(first.timeline)).toBe(4)
  timeline = extend(timeline, [edits(5)])
  const second = pick(viewOf(timeline))
  expect(second.timeline).toBe(timeline)
  expect(until.get(first.timeline)).toBe(4)
  // The page let go of the beginning, was told that something was left out, or lost the connection.
  const others = [
    { ...timeline, earlier: { seq: 2, about: 0 } as unknown as NonNullable<Timeline["earlier"]> },
    { ...timeline, cut: [], missing: 5 },
    { ...timeline, cut: [], missing: 7 },
  ]
  for (const other of others) expect(pick(viewOf(other)).timeline).toBe(other)
  expect(pick(viewOf(others[2]!, false)).loaded).toBe(false)
})
