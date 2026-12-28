import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import type { ScheduledConfig } from "@veynode/protocol";

import type { KeptTask } from "../store/scheduled-store";
import type { Outcome } from "../mcp/letter-tools";
import { Scheduled } from "./scheduled";

const MINUTE = 60_000;
const START = Date.parse("2026-12-25T08:50:00Z");
const DAILY: ScheduledConfig = {
  ...{ name: "Tests", text: "Run the tests", agent: "claude", cwd: "/shop", zone: "UTC", changes: "ask" },
  when: { kind: "daily", days: [1, 2, 3, 4, 5, 6, 7], time: "09:00" },
};

let kept: KeptTask[];
/** The chats that were started, and how they came out. */
let chats: Map<string, Outcome | undefined>;
/** Those that begin again by themselves after a restart. */
const goesOn = new Set<string>();
let dropped: string[];
let failed: string[];
let begins: () => void;

const make = () => {
  const scheduled = new Scheduled({
    store: { all: () => kept, set: (tasks) => void (kept = tasks) },
    begin: ({ chat }) => {
      begins();
      if (chat !== undefined) return chat;
      const id = `chat ${chats.size + 1}`;
      chats.set(id, undefined);
      return id;
    },
    outcomeOf: (id) => (chats.has(id) ? chats.get(id) : null),
    isAtWork: (id) => goesOn.has(id),
    take: (chat) => {
      if (!chats.has(chat)) throw new Error("This chat does not exist");
      return { agent: "codex", cwd: "/cart" };
    },
    hasChat: (id) => chats.has(id),
    drop: (id) => void dropped.push(id),
    onFailed: (_task, why) => void failed.push(why),
    onChange: () => {},
  });
  scheduled.start();
  return scheduled;
};
const pass = (minutes: number) => {
  for (let i = 0; i < minutes; i++) jest.advanceTimersByTime(MINUTE);
};
const ends = (scheduled: Scheduled, how: Outcome["how"], text?: string) => {
  const id = `chat ${chats.size}`;
  chats.set(id, { how, text });
  scheduled.rests(id);
};
const states = () => kept[0]!.runs.map(({ state }) => state);

beforeEach(() => {
  [kept, chats, dropped, failed, begins] = [[], new Map(), [], [], () => {}];
  jest.useFakeTimers({ now: START });
});
afterEach(() => {
  jest.useRealTimers();
  goesOn.clear();
});

test("it runs at its time, keeps what came of it, and tells the next run", () => {
  const scheduled = make();
  const id = scheduled.set(DAILY);
  pass(9);
  expect(chats.size).toBe(0);
  pass(2);
  expect(states()).toEqual(["running"]);
  // Not over: it waits for the person.
  scheduled.rests("chat 1");
  expect(states()).toEqual(["running"]);
  ends(scheduled, "done", "\n## 2 tests **fail**\n\nBoth in cart.test.ts");
  expect(kept[0]!.runs[0]).toMatchObject({ state: "done", said: "2 tests fail" });
  expect(scheduled.resultOf(id, kept[0]!.runs[0]!.id)).toContain("cart.test.ts");
  expect(scheduled.told()[0]!.runs[0]).not.toHaveProperty("text");
  expect(scheduled.noteFor(id)).toContain("cart.test.ts");
  expect(new Date(kept[0]!.next!).toISOString()).toBe("2026-12-26T09:00:00.000Z");
});

test("days that were slept through come once, and late", () => {
  const scheduled = make();
  scheduled.set(DAILY);
  jest.setSystemTime(START + 3 * 24 * 60 * MINUTE + 60 * MINUTE);
  pass(3);
  expect(chats.size).toBe(1);
  expect(kept[0]!.runs[0]!.due).toBe(Date.parse("2026-12-25T09:00:00Z"));
  expect(new Date(kept[0]!.next!).toISOString()).toBe("2026-12-29T09:00:00.000Z");
});

test("while a run is not over the next ones are left out, and are one line", () => {
  const scheduled = make();
  scheduled.set({ ...DAILY, when: { kind: "hourly", minute: 0 } });
  pass(200);
  expect(chats.size).toBe(1);
  expect(states()).toEqual(["skipped", "running"]);
  ends(scheduled, "done", "Nothing new.");
  expect(kept[0]!.runs[1]).toMatchObject({ quiet: true, seen: true });
  pass(60);
  expect(states()).toEqual(["running", "skipped", "done"]);
});

test("after three failures in a row it rests until the person says so", () => {
  const scheduled = make();
  const id = scheduled.set({ ...DAILY, when: { kind: "hourly", minute: 0 } });
  pass(11);
  ends(scheduled, "failed", "No connection");
  begins = () => {
    throw new Error("/shop is not a folder");
  };
  pass(120);
  expect(states()).toEqual(["failed", "failed", "failed"]);
  expect(failed).toEqual(["/shop is not a folder", "/shop is not a folder"]);
  expect(kept[0]).toMatchObject({ paused: "failures", next: undefined });
  pass(120);
  expect(states()).toHaveLength(3);
  scheduled.pause(id, false);
  expect(kept[0]!.next).toBeGreaterThan(Date.now());
});

test("what ran when the node stopped is over after its start, and nothing that is due is lost", () => {
  const before = make();
  before.set({ ...DAILY, when: { kind: "hourly", minute: 0 } });
  pass(11);
  before.close();
  chats.set("chat 1", { how: "failed", text: "Veynode was restarted" });
  pass(60);
  expect(chats.size).toBe(1);
  make();
  expect(kept[0]!.runs[0]).toMatchObject({ state: "failed", said: "Veynode was restarted" });
  pass(1);
  expect(chats.size).toBe(2);
});

test("a run that goes on by itself after a restart is still the same one", () => {
  const before = make();
  before.set(DAILY);
  pass(11);
  before.close();
  goesOn.add("chat 1");
  const scheduled = make();
  expect(states()).toEqual(["running"]);
  ends(scheduled, "done", "Done");
  expect(states()).toEqual(["done"]);
});

test("only the last runs are kept, and once is over after its time", () => {
  const scheduled = make();
  const id = scheduled.set({ ...DAILY, when: { kind: "once", date: "2026-12-25", time: "09:00" } });
  pass(11);
  ends(scheduled, "done", "Done");
  expect(kept[0]!.next).toBeUndefined();
  for (let i = 0; i < 15; i++) {
    scheduled.run(id);
    ends(scheduled, "done", "Done");
  }
  expect(kept[0]!.runs).toHaveLength(15);
  expect(dropped).toEqual(["chat 1"]);
  expect(() => scheduled.set({ ...DAILY, when: { kind: "once", date: "2026-12-25", time: "09:00" } })).toThrow("over");
  // The words of one that is over can still be changed.
  scheduled.set({ ...DAILY, name: "Again", when: { kind: "once", date: "2026-12-25", time: "09:00" } }, id);
  expect(kept[0]!.name).toBe("Again");
});

test("what was allowed holds for the same folder and agent only", () => {
  const scheduled = make();
  const id = scheduled.set(DAILY);
  scheduled.allow(id, { id: "edit", text: "Change files" });
  scheduled.set({ ...DAILY, name: "Other" }, id);
  expect(kept[0]!.allowed).toHaveLength(1);
  scheduled.set({ ...DAILY, cwd: "/else" }, id);
  expect(kept[0]!.allowed).toEqual([]);
});

test("a task goes on in its chat each time, and rests once that is deleted until it has another place", () => {
  const scheduled = make();
  chats.set("old", undefined);
  const other = scheduled.set({ ...DAILY, chat: "old" });
  const id = scheduled.set({ ...DAILY, chat: "old" });
  expect(kept[1]).toMatchObject({ agent: "codex", cwd: "/cart" });
  pass(11);
  expect(kept.map(({ runs }) => runs[0]?.sessionId)).toEqual(["old", "old"]);
  chats.set("old", { how: "done", text: "All fine" });
  scheduled.rests("old");
  expect(kept.map(({ runs }) => runs[0]?.state)).toEqual(["done", "done"]);

  scheduled.pause(other, true);
  chats.delete("old");
  scheduled.gone("old");
  expect(kept.map(({ paused, next }) => [paused, next])).toEqual([
    ["chat", undefined],
    ["chat", undefined],
  ]);
  // Not of the one that the person had paused.
  expect(failed).toHaveLength(1);
  expect(() => scheduled.pause(id, false)).toThrow("was deleted");
  expect(() => scheduled.run(id)).toThrow("was deleted");
  expect(() => scheduled.set({ ...DAILY, chat: "old" }, id)).toThrow("does not exist");
  scheduled.set(DAILY, id);
  expect([kept[1]!.paused, kept[1]!.chat]).toEqual([undefined, undefined]);
  expect(kept[1]!.next).toBeGreaterThan(Date.now());
});
