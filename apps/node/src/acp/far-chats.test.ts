import type { ChatOutcome } from "@veynode/protocol";
import { afterEach, beforeEach, expect, jest, test } from "bun:test";

import type { OtherComputer } from "../mcp/other-computer";
import type { FarChat } from "../store/session-store";
import { FarChats } from "./far-chats";

type Answer = ChatOutcome | { gone: string };

let kept: FarChat[];
let heard: string[];
let stopped: string[];
/** What is asked of Mini for the end of a chat, each until the test answers it. */
let asked: ReturnType<typeof Promise.withResolvers<Answer>>[];
let sends: () => Promise<"idle">;
let chats: FarChats;

const begun = () => {
  const mini = {
    ...{ id: "mini", name: "Mini" },
    chats: {
      begin: async () => "far",
      send: () => sends(),
      outcome: () => {
        asked.push(Promise.withResolvers<Answer>());
        return asked.at(-1)!.promise;
      },
      stop: ({ chat }: { chat: string }) => void stopped.push(chat),
    },
  } as unknown as OtherComputer;
  return new FarChats({
    own: "own",
    others: () => [mini],
    from: () => "Claude Code · Lead",
    kept: () => kept,
    keep: (all) => void (kept = all),
    receive: (letter) => void heard.push(letter),
  });
};
const start = () =>
  chats.begin({ chats: { begin: async () => "far" }, id: "mini" } as unknown as OtherComputer, {
    ...{ agent: { id: "codex", name: "Codex" }, message: "go", title: "Look", reports: true },
    ...{ folder: undefined, model: undefined, changes: undefined },
  });
const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

beforeEach(() => {
  jest.useFakeTimers();
  [kept, heard, stopped, asked] = [[], [], [], []];
  sends = async () => "idle";
  chats = begun();
});
afterEach(() => {
  chats.end();
  jest.useRealTimers();
});

test("how its work came out is heard once, also when the line broke meanwhile", async () => {
  await start();
  expect(chats.working).toBe(1);
  asked[0]!.reject(new Error("That computer went away"));
  await settle();
  expect(heard).toEqual([]);
  jest.advanceTimersByTime(2_000);
  await settle();
  asked[1]!.resolve({ status: "idle", outcome: { how: "done", text: "all fine" } });
  await settle();
  expect(heard).toHaveLength(1);
  expect(heard[0]).toContain('kind="done" chat="far" from="Codex · Look · Mini"');
  expect(heard[0]).toContain("all fine");
  expect([chats.working, asked.length]).toEqual([0, 2]);
});

test("after a restart it goes on waiting, and a chat that was deleted there is the end of it", async () => {
  await start();
  chats.end();
  expect(kept[0]?.waits).toBe(true);
  chats = begun();
  chats.resume();
  chats.resume();
  expect(asked).toHaveLength(2);
  // Of the time before.
  asked[0]!.resolve({ status: "idle", outcome: { how: "done" } });
  asked[1]!.resolve({ gone: "This chat does not exist any more" });
  await settle();
  expect(heard).toHaveLength(1);
  expect(heard[0]).toContain('kind="stopped"');
});

test("what waits for the person there is said once", async () => {
  await start();
  for (const i of [0, 1]) {
    asked[i]!.resolve({ status: "waiting" });
    await settle();
  }
  expect(heard).toHaveLength(1);
  expect(chats.hears("far")).toBe(true);
});

test("a stop goes there too, and nothing comes after it", async () => {
  await start();
  chats.stop();
  asked[0]!.resolve({ status: "idle", outcome: { how: "stopped" } });
  await settle();
  expect([stopped, heard, chats.working]).toEqual([["far"], [], 0]);
  chats.stop();
  expect(stopped).toHaveLength(1);
});

test("a message that did not get there leaves it waiting for the answer to the one before", async () => {
  await start();
  sends = () => Promise.reject(new Error("is not connected now"));
  await expect(chats.send("far", "more", false)).rejects.toThrow("not connected");
  expect(chats.hears("far")).toBe(true);
  sends = async () => "idle";
  await chats.send("far", "more", false);
  expect(chats.hears("far")).toBe(false);
});
