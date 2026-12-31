import { emptyTimeline, extend } from "@veynode/chat/log"
import type { SessionEvent, SubagentTalk } from "@veynode/protocol"
import { describe, expect, test } from "bun:test"

import { drawn, grow, withAsks } from "./subagent-talk"

const said = (seq: number, text: string) =>
  ({
    type: "update",
    seq,
    at: seq,
    update: { sessionUpdate: "agent_message_chunk", messageId: `m${seq}`, content: { type: "text", text } },
  }) as SessionEvent
const call = (seq: number, id: string, status: "in_progress" | "completed", parent?: string) =>
  ({
    type: "update",
    seq,
    at: seq,
    update: {
      sessionUpdate: "tool_call",
      toolCallId: id,
      title: id,
      status,
      ...(parent && { _meta: { claudeCode: { parentToolUseId: parent } } }),
    },
  }) as SessionEvent
const talk = (events: SessionEvent[], more: Partial<SubagentTalk> = {}): SubagentTalk => ({
  events,
  state: "running",
  next: "n",
  ...more,
})
const texts = (items: { kind: string }[]) => items.map((item) => ("text" in item ? item.text : item.kind))

describe("parts of a subagent's talk", () => {
  test("what came since goes to the end, once, and items stay", () => {
    const first = grow(undefined, talk([said(1, "a")]), "after")
    const next = grow(first, talk([said(1, "a"), said(2, "b")]), "after")
    expect(texts(next.timeline.items)).toEqual(["a", "b"])
    expect(next.timeline.items[0]).toBe(first.timeline.items[0]!)
  })

  test("an answer that brings nothing gives back the same object", () => {
    const first = grow(undefined, talk([said(1, "a")]), "after")
    expect(grow(first, talk([]), "after")).toBe(first)
  })

  test("the part before goes to the beginning, and says what is before it", () => {
    const first = grow(undefined, talk([said(3, "c")], { earlier: "e" }), "after")
    expect(first.timeline.earlier?.seq).toBe(3)
    const all = grow(first, talk([said(1, "a"), said(3, "c")]), "before")
    expect(texts(all.timeline.items)).toEqual(["a", "c"])
    expect(all.timeline.earlier).toBeUndefined()
    expect(all.talk.next).toBe("n")
    // And what comes after does not bring the old cursor back.
    expect(grow(all, talk([], { earlier: "x" }), "after").talk.earlier).toBeUndefined()
  })

  test("another file takes the place of what was there", () => {
    const first = grow(undefined, talk([said(1, "a")]), "after")
    expect(texts(grow(first, talk([said(1, "z")], { anew: true }), "after").timeline.items)).toEqual(["z"])
  })

  test("begun anew within the same talk, what was before stays", () => {
    const first = grow(undefined, talk([said(1, "a"), said(2, "b")]), "after")
    const next = grow(first, talk([said(2, "b"), said(3, "c")], { anew: true, earlier: "x" }), "after")
    expect(texts(next.timeline.items)).toEqual(["a", "b", "c"])
    expect(next.talk.earlier).toBeUndefined()
  })

  test("once it is over it is asked once more", () => {
    const first = grow(undefined, talk([said(1, "a")]), "after")
    const ended = grow(first, talk([], { state: "completed" }), "after")
    expect(ended.settled).toBe(false)
    expect(grow(ended, talk([], { state: "completed" }), "after").settled).toBe(true)
    expect(grow(undefined, talk([], { state: "failed" }), "after").settled).toBe(true)
  })

  test("what it was asked is first, and nothing runs once it is over", () => {
    const kept = grow(undefined, talk([call(1, "x", "in_progress")], { state: "stopped", asked: "Do it" }), "after")
    const { items } = drawn(kept)
    expect(texts(items)).toEqual(["Do it", "tool"])
    expect(items[1]).toMatchObject({ status: "stopped" })
    expect(drawn({ ...kept, talk: { ...kept.talk, earlier: "e" } }).items).toHaveLength(1)
  })

  test("what it was asked is shown once, and an empty thought not at all", () => {
    const asked = { type: "prompt", seq: 1, at: 1, content: [{ type: "text", text: "Do it" }] } as SessionEvent
    const thought = {
      type: "update",
      seq: 2,
      at: 2,
      update: { sessionUpdate: "agent_thought_chunk", content: { type: "text", text: "" } },
    } as SessionEvent
    const { items } = drawn(grow(undefined, talk([asked, thought, said(3, "a")], { asked: "Do it" }), "after"))
    expect(texts(items)).toEqual(["Do it", "a"])
    expect(items[0]).toMatchObject({ asked: true })
  })

  test("a question of its own is shown in it", () => {
    const own = drawn(grow(undefined, talk([call(1, "x", "in_progress")]), "after"))
    const ask = (seq: number, id: string) =>
      ({
        type: "permission",
        seq,
        at: seq,
        requestId: `r ${id}`,
        options: [],
        toolCall: { toolCallId: id },
      }) as SessionEvent
    const session = extend(emptyTimeline, [
      call(1, "task", "in_progress"),
      call(2, "x", "in_progress", "task"),
      call(3, "other", "in_progress"),
      ask(4, "x"),
      ask(5, "other"),
    ])
    const shown = withAsks(own, session, "task")
    expect(shown.items).toHaveLength(1)
    expect(shown.items[0]).toMatchObject({ id: "x", ask: { requestId: "r x" } })
  })
})
