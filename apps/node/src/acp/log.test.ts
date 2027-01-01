import { expect, test } from "bun:test";
import type { SessionEntry, SessionEvent, SessionUpdate } from "@veynode/protocol";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Log } from "./log";
import { logAfter, logBefore } from "./parts";

const call = (toolCallId: string, status: "in_progress" | "completed"): SessionEntry => ({
  type: "update",
  update: {
    sessionUpdate: status === "completed" ? "tool_call_update" : "tool_call",
    toolCallId,
    status,
    ...(status === "completed" && { content: [{ type: "diff", path: "/w/a.ts", oldText: "a", newText: toolCallId }] }),
  } as SessionUpdate,
});

test("a log is the same from the disk as while it was written, and has all of a call that ended long ago", () => {
  const home = mkdtempSync(join(tmpdir(), "veynode-log-"));
  try {
    const path = join(home, "events.jsonl");
    const written = new Log(path);
    const events: SessionEvent[] = [];
    const say = (entry: SessionEntry) => {
      const event = { seq: events.length + 1, at: events.length, ...entry };
      events.push(event);
      written.add(event);
      written.write();
    };
    say(call("background", "in_progress"));
    for (let turn = 0; turn < 300; turn++) {
      say({ type: "prompt", content: [{ type: "text", text: `${turn}` }] });
      say(call(`t${turn}`, "in_progress"));
      if (turn === 20) say(call("background", "completed"));
      say(call(`t${turn}`, "completed"));
      say({ type: "turn_end", stopReason: "end_turn" });
    }
    const about = (id: string) =>
      events.filter(
        (event) => event.type === "update" && "toolCallId" in event.update && event.update.toolCallId === id,
      );
    for (const log of [written, new Log(path)]) {
      expect([...log.entries()]).toEqual(events);
      for (const id of ["background", "t0", "t150", "t299"]) expect(log.about(id)).toEqual(about(id));
      expect([...log.changes()].map(([first]) => first)).toHaveLength(301);
      const { events: last, earlier } = logAfter(log, { after: 0 });
      expect(last.at(-1)?.seq).toBe(events.length);
      // It ends the call that began before all others, so what is before it goes with what is after.
      expect(logBefore(log, earlier!.seq).events[0]?.seq).toBe(1);
    }
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("a later update can refer across several pages, including from a partly filled last page", () => {
  const log = new Log("/nowhere/events.jsonl");
  const add = (entry: SessionEntry) => log.add({ seq: log.length + 1, at: log.length, ...entry });
  add(call("first", "in_progress"));
  for (let i = 0; i < 1200; i++) add({ type: "prompt", content: [] });
  expect(log.reachFrom(1)).toBe(Infinity);
  add(call("first", "completed"));
  expect(log.reachFrom(1)).toBe(0);
  expect(log.reachFrom(log.length - 1)).toBe(0);
  expect(log.reachFrom(log.length)).toBe(Infinity);
});

test("an App can precede its call, and interleaved edits are ordered by their first diff", () => {
  const log = new Log("/nowhere/events.jsonl");
  const entries: SessionEntry[] = [
    {
      type: "app",
      app: {
        id: "app",
        toolCallId: "one",
        title: "Files",
        server: "files",
        tool: "list",
        view: "ui://files",
        input: {},
      },
    },
    call("one", "in_progress"),
    call("two", "in_progress"),
    call("two", "completed"),
    call("one", "completed"),
    call("two", "completed"),
  ];
  entries.forEach((entry, i) => log.add({ seq: i + 1, at: i, ...entry }));
  const seqs = (events: SessionEvent[]) => events.map(({ seq }) => seq);
  expect(seqs(log.about("one"))).toEqual([2, 5]);
  expect(seqs(log.about("two", 4))).toEqual([3, 4]);
  expect([...log.changes(4)].map(seqs)).toEqual([[3, 4]]);
  expect([...log.changes()].map(seqs)).toEqual([
    [3, 4, 6],
    [2, 5],
  ]);
});
