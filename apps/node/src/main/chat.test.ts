import { expect, test } from "bun:test";
import type { Session, SessionEntry } from "@veynode/protocol";

import type { News, NodeLink } from "./ask-node";
import { run } from "./chat";

const chat = (id: string, more?: Partial<Session>): Session => ({
  ...{ id, agent: "claude", cwd: "/work", title: id, status: "idle", createdAt: 1, updatedAt: 1 },
  ...more,
});

/** A node that says `then` once it has a prompt, with the id that this was sent with. */
function nodeWith(sessions: Session[], then: (promptId: string) => News[] = () => []) {
  let listen: (news: News) => void;
  const link: NodeLink = {
    hello: { name: "Laptop", sessions, agents: [{ id: "claude" }] } as NodeLink["hello"],
    ask: (async (method: string, params: { id?: string }) => {
      if (method === "session/prompt") queueMicrotask(() => then(params.id!).forEach(listen));
      return null;
    }) as NodeLink["ask"],
    hear: (listener) => (listen = listener),
    lost: new Promise<never>(() => {}),
    close: () => {},
  };
  return link;
}

const none = { reach: () => Promise.reject(new Error("there is no other computer")) };
const log = (...entries: SessionEntry[]): News => ({
  event: "log",
  sessionId: "c1",
  entries: entries.map((entry, seq) => ({ seq, at: 1, ...entry })),
});
const says = (text: string, _meta?: Record<string, unknown>): SessionEntry => ({
  type: "update",
  update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text }, ...(_meta && { _meta }) },
});
const ends: SessionEntry = { type: "turn_end", stopReason: "end_turn" };

test("waiting gives what the agent answered to that message, and nothing else", async () => {
  const link = nodeWith([chat("c1", { status: "running" })], (id) => [
    log(says("of the turn before"), ends),
    log(
      { type: "prompt", id, content: [] },
      says("Look"),
      says("ing."),
      says("a subagent", {
        claudeCode: { parentToolUseId: "t" },
      }),
    ),
    log({ type: "update", update: { sessionUpdate: "tool_call", toolCallId: "t", title: "ls" } }, says("Done."), ends),
  ]);
  expect(await run(link, ["send", "c1", "go"], { wait: true, json: true }, none)).toEqual({
    text: JSON.stringify({ id: "c1", status: "done", reply: "Looking.\n\nDone." }),
  });
});

test("waiting ends where the agent asks for something, also where it did so before", async () => {
  const asking = { requestId: "r", at: 1, text: "rm -rf dist" };
  const asks = nodeWith([chat("c1")], () => [{ event: "session", session: chat("c1", { asking }) }]);
  expect(await run(asks, ["send", "c1", "go"], { wait: true }, none)).toMatchObject({ waits: true });
  // The message only waits behind the question, and the node says nothing.
  const asked = nodeWith([chat("c1", { asking })]);
  expect(await run(asked, ["send", "c1", "go"], { wait: true }, none)).toMatchObject({ waits: true });
});

test("a chat is named by the beginning of its id, where only one begins so", async () => {
  const link = nodeWith([chat("abc-1"), chat("abd-2")]);
  expect((await run(link, ["stop", "abc"], {}, none)).text).toBe("Stopped abc-1");
  await expect(run(link, ["stop", "ab"], {}, none)).rejects.toThrow("2 chats");
  await expect(run(link, ["stop", "x"], {}, none)).rejects.toThrow("no chat");
});

test("a chat of another computer is found by its id, and a new one begins in the same project there", async () => {
  const asked: [string, unknown][] = [];
  const noting = (link: NodeLink, answers: Record<string, unknown>) => {
    link.ask = (async (method: string, params: unknown) => {
      asked.push([method, params]);
      return answers[method] ?? null;
    }) as NodeLink["ask"];
    return link;
  };
  const project = { roots: ["a".repeat(40)], within: "" };
  const here = noting(nodeWith([]), { "folder/project": project });
  here.hello.computers = [{ id: "k", name: "Mini", online: true }];
  const there = noting(nodeWith([chat("far-1")]), { "folder/same": "/there/repo", "session/create": { id: "new-1" } });
  const given = { reach: async () => there, folder: "/here/repo" };

  expect((await run(here, ["stop", "far"], {}, given)).text).toBe("Stopped far-1");
  asked.length = 0;
  await run(here, ["new", "go"], { on: "mini" }, given);
  expect(asked.slice(0, 3)).toEqual([
    ["folder/project", { path: "/here/repo" }],
    ["folder/same", project],
    ["session/create", { agent: "claude", cwd: "/there/repo", config: {} }],
  ]);
});
