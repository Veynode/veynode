import { type Params, readLetter, type Session } from "@veynode/protocol";
import { beforeEach, expect, test } from "bun:test";
import { homedir } from "node:os";
import { join } from "node:path";

import type { Outcome } from "../mcp/office";
import { ChatsForOthers } from "./chats-for-others";
import type { Correspondent } from "./letters";

let isOpen: boolean;
let begun: { folder: string | undefined; letter: string; model: string | undefined }[];
let received: string[];
let stops: number;
let isJoined: boolean;
let outcome: Outcome | undefined;
let chats: ChatsForOthers;

beforeEach(() => {
  [isOpen, begun, received, stops, isJoined, outcome] = [true, [], [], 0, false, undefined];
  const session = { id: "far", startedBy: "theirs", status: "running" } as Session;
  const chat = {
    session,
    get isJoined() {
      return isJoined;
    },
    receive: (text: string) => void received.push(text),
    release: () => {},
    stop: () => void stops++,
  } as unknown as Correspondent;
  chats = new ChatsForOthers({
    begin: (_agent, folder, _text, { letter, model }) => {
      begun.push({ folder, letter, model });
      return "far";
    },
    models: () => [{ id: "small-5", name: "Small 5" }],
    find: (id) => (id === "far" ? { chat, outcome: () => outcome } : undefined),
    isHere: (id) => id === "mine",
    isOpen: () => isOpen,
  });
});

const work = (more: Partial<Params<"chat/begin">> = {}): Params<"chat/begin"> => ({
  ...{ sessionId: "theirs", from: "Claude Code · Lead", call: "1", agent: "codex", message: "go", title: "Look" },
  ...more,
});

test("a request that is asked once more begins no second chat", () => {
  expect([chats.begin(work(), "Air"), chats.begin(work(), "Air")]).toEqual(["far", "far"]);
  expect(begun).toHaveLength(1);
  const sent = { sessionId: "theirs", from: "", chat: "far", message: "more", call: "2" };
  for (const _ of [1, 2]) chats.send(sent, "Air");
  expect(received).toHaveLength(1);
});

test("folders are from the home folder, and the letter says which computer it is from", () => {
  for (const [i, folder] of ["code/app", "~/code/app", "~", undefined].entries())
    chats.begin(work({ folder, call: `${i}`, model: "small" }), "Air");
  const app = join(homedir(), "code/app");
  expect(begun.map(({ folder }) => folder)).toEqual([app, app, homedir(), undefined]);
  expect(begun[0]!.model).toBe("small-5");
  expect(readLetter(begun[0]!.letter)).toMatchObject({
    kind: "began",
    chat: "theirs",
    from: "Claude Code · Lead · Air",
  });
});

test("an agent reaches only the chats that it has begun, and begins none where it may not", async () => {
  await expect(chats.outcome({ sessionId: "another", chat: "far", ms: 0 })).rejects.toThrow("does not exist");
  await expect(chats.outcome({ sessionId: "theirs", chat: "mine", ms: 0 })).rejects.toThrow("does not exist");
  isOpen = false;
  expect(() => chats.begin(work(), "Air")).toThrow("does not let");
  expect(begun).toEqual([]);
  // What it began before is heard to its end.
  outcome = { how: "done", text: "fine" };
  expect(await chats.outcome({ sessionId: "theirs", chat: "far", ms: 60_000 })).toEqual({ status: "running", outcome });
});

test("a stop does not end what the person has gone on with", () => {
  chats.stop({ sessionId: "theirs", chat: "far" });
  isJoined = true;
  chats.stop({ sessionId: "theirs", chat: "far" });
  expect(stops).toBe(1);
});
