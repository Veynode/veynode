import type { Session } from "@veynode/protocol";
import { expect, test } from "bun:test";
import { realpathSync } from "node:fs";
import { tmpdir } from "node:os";

import { Consent } from "./consent";
import { officeTools } from "./letter-tools";
import type { Office, Outcome } from "./office";
import type { OtherComputer } from "./other-computer";
import { runTool } from "./tool";

const mini = {
  ...{ id: "mini", name: "Mini" },
  chats: { agents: async () => [{ id: "codex", name: "Codex" }] },
} as unknown as OtherComputer;

function setup(answers: string[], working = 0, mine: Partial<Session> = {}) {
  const chat = (id: string, more: Partial<Session> = {}): Session => ({
    ...{ id, agent: "claude", cwd: tmpdir(), title: `Chat ${id}`, status: "idle", createdAt: 0, updatedAt: 0 },
    ...more,
  });
  const [did, asked, linked]: string[][] = [[], [], []];
  const places = new Set<string>();
  const state: { isAlone: boolean; named: string; hears: boolean; outcome?: Outcome } = {
    ...{ isAlone: false, named: "", hears: false },
  };
  const office: Office = {
    own: "own",
    list: () => [chat("own", mine), chat("other", { status: "running" }), chat("side", { parentSessionId: "other" })],
    agents: () => [
      { id: "claude", name: "Claude Code" },
      { id: "codex", name: "Codex" },
    ],
    begin: (agent, folder, text, { model }) => {
      places.add(folder);
      return `${did!.push([`begin ${agent} ${text}`, model].filter(Boolean).join(" "))}`;
    },
    models: () => [
      { id: "small", name: "Small 5" },
      { id: "large", name: "Large 5" },
    ],
    working: () => working,
    isLinked: (id) => linked!.includes(id),
    link: (id) => void linked!.push(id),
    isNamed: (agent) => state.named === agent,
    isAlone: () => state.isAlone,
    goOn: () => void (state.isAlone = false),
    hears: () => state.hears,
    waitsInScript: () => void (state.hears = false),
    outcome: () => state.outcome,
    send: (id, text) => void did!.push(`send ${id} ${text}`),
    far: {
      computer: (name) => (name === undefined ? undefined : mini),
      opened: async () => void did!.push("opened"),
      until: () => new AbortController().signal,
      wrote: () => {},
      waitsInScript: () => void (state.hears = false),
      chats: {
        find: (id) =>
          id === "far" ? { chat: id, device: "mini", agent: "Codex", title: "Far", there: () => mini } : undefined,
        begin: async (_, { agent, message }) => {
          did!.push(`begin on Mini ${agent.id} ${message}`);
          return "far";
        },
        send: async (id, text) => {
          did!.push(`send ${id} ${text}`);
          return "idle";
        },
        hears: () => state.hears,
        outcome: async () => ({ status: "idle", outcome: state.outcome }),
      },
    },
    consent: new Consent(),
    ask: (title) => {
      asked!.push(title);
      return Promise.resolve(answers.shift());
    },
  };
  const tools = officeTools(office);
  const call = async (name: string, args: Record<string, unknown>) => JSON.stringify(await runTool(tools, name, args));
  return { call, did: did!, asked: asked!, state, office, places };
}

test("each chat is asked for, until the person allows them all", async () => {
  const { call, did, asked } = setup(["once", "always"]);
  for (const message of ["one", "two", "three"]) await call("start_chat", { agent: "codex", message, title: "Look" });
  expect(asked).toHaveLength(2);
  expect(did).toEqual(["begin codex one", "begin codex two", "begin codex three"]);
});

test("to work without a question is asked for each time", async () => {
  const { call, did, asked } = setup(["always", "once", "no"]);
  for (const message of ["one", "two"]) await call("start_chat", { agent: "codex", message, title: "Look" });
  for (const message of ["three", "four"])
    await call("start_chat", { agent: "codex", message, title: "Do", changes: "allowed" });
  expect(asked).toHaveLength(3);
  expect(did).toEqual(["begin codex one", "begin codex two", "begin codex three"]);
});

test("a model is known by a part of its name, but not by one that several have", async () => {
  const { call, did, asked } = setup(["once"]);
  expect(await call("start_chat", { message: "one", title: "Look", model: "5" })).toContain("small (Small 5)");
  await call("start_chat", { message: "one", title: "Look", model: "Smal" });
  expect(asked).toHaveLength(1);
  expect(did).toEqual(["begin claude one small"]);
});

test("nothing begins without a yes, an agent or room for it", async () => {
  const { call, did, asked } = setup(["no"]);
  await call("start_chat", { message: "one", title: "Look" });
  await call("start_chat", { message: "one", title: "Look", agent: "nobody" });
  await setup([], 8).call("start_chat", { message: "one", title: "Look" });
  expect(asked).toHaveLength(1);
  expect(did).toEqual([]);
});

test("two chats are asked for once, and again when they went on for long", async () => {
  const { call, did, asked, state } = setup(["once", "no"]);
  await call("send_to_chat", { chat: "other", message: "one" });
  await call("send_to_chat", { chat: "other", message: "two" });
  state.isAlone = true;
  await call("send_to_chat", { chat: "other", message: "three" });
  for (const chat of ["own", "side", "gone"]) await call("send_to_chat", { chat, message: "four" });
  expect(asked).toEqual(["Write to another chat", "Let two chats go on"]);
  expect(did).toEqual(["send other one", "send other two"]);
});

test("while the person lets the agent do all, chats begin and are written to without a question", async () => {
  const { call, did, asked, state, office } = setup([]);
  office.consent.isBypassed = () => true;
  await call("start_chat", { agent: "codex", message: "one", title: "Do", changes: "allowed" });
  await call("send_to_chat", { chat: "other", message: "two" });
  state.isAlone = true;
  await call("send_to_chat", { chat: "other", message: "three" });
  expect([did, asked]).toEqual([["begin codex one", "send other two", "send other three"], []]);
});

test("a chat with an agent the person has just named begins at once, but not elsewhere or with more rights", async () => {
  const { call, did, asked, state, places } = setup(["no", "no", "no", "no"]);
  state.named = "codex";
  await call("start_chat", {
    agent: "codex",
    message: "one",
    title: "Look",
    changes: "never",
    folder: realpathSync(tmpdir()),
  });
  await call("start_chat", { agent: "claude", message: "two", title: "Look", changes: "never" });
  await call("start_chat", { agent: "codex", message: "three", title: "Look", changes: "never", folder: "/" });
  await call("start_chat", { agent: "codex", message: "four", title: "Do", changes: "allowed" });
  await call("start_chat", { agent: "codex", message: "five", title: "Do" });
  expect([did, asked.length]).toEqual([["begin codex one"], 4]);
  expect([...places]).toEqual([tmpdir()]);
});

test("the answer of a chat is waited for, but only of one it may write to", async () => {
  const { call, state, office } = setup([]);
  expect(await call("wait_for_chat", { chat: "other" })).toContain("no work to such a chat");
  office.link("other");
  const answer = call("wait_for_chat", { chat: "other" });
  state.outcome = { how: "done", text: "All well" };
  expect(await answer).toContain("All well");
});

test("what comes by itself is not waited for, but by an agent in a script, which then hears it once", async () => {
  const { call, state, office } = setup([]);
  office.link("other");
  state.hears = true;
  expect(await call("wait_for_chat", { chat: "other" })).toContain("comes to you by itself");
  state.outcome = { how: "done", text: "All well" };
  expect(await call("wait_for_chat", { chat: "other", script: true })).toContain("All well");
  expect(state.hears).toBe(false);
});

test("a chat does not wait for the one that waits for it", async () => {
  const { call, office } = setup([], 0, { startedBy: "other" });
  office.link("other");
  expect(await call("wait_for_chat", { chat: "other" })).toContain("gave you your work");
});

test("work can be given elsewhere when the folder of the chat is gone", async () => {
  const { call, places } = setup(["once"], 0, { cwd: "/nowhere/at/all" });
  await call("start_chat", { agent: "codex", message: "one", title: "Look", folder: tmpdir() });
  expect([...places]).toEqual([tmpdir()]);
});

test("on another computer a chat is asked for too, and what is allowed for it is not for here", async () => {
  const { call, did, asked } = setup(["always", "no"]);
  const far = { computer: "Mini", agent: "codex", title: "Look" };
  for (const message of ["one", "two"]) await call("start_chat", { ...far, message });
  await call("start_chat", { agent: "codex", message: "three", title: "Look" });
  expect(asked).toEqual(["Start a chat with Codex on Mini", "Start a chat with Codex"]);
  expect(did).toEqual(["opened", "begin on Mini codex one", "opened", "begin on Mini codex two"]);
  expect(await call("start_chat", { ...far, agent: "claude", message: "four" })).toContain("There are Codex");
});

test("one there is written to and waited for by its id alone", async () => {
  const { call, did, asked, state } = setup(["no"]);
  await call("send_to_chat", { chat: "far", message: "one" });
  state.isAlone = true;
  await call("send_to_chat", { chat: "far", message: "two" });
  expect(asked).toEqual(["Let two chats go on"]);
  expect(did).toEqual(["opened", "send far one", "opened"]);
  Object.assign(state, { hears: true, outcome: { how: "done", text: "all fine" } });
  expect(await call("wait_for_chat", { chat: "far" })).not.toContain("all fine");
  expect(await call("wait_for_chat", { chat: "far", script: true })).toContain("all fine");
});
