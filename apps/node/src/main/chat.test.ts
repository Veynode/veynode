import { expect, test } from "bun:test";
import type { Session, SessionEntry } from "@veynode/protocol";

import type { News, NodeLink } from "./ask-node";
import { run, waitForChatNode } from "./chat";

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

test("an answer shows all that is asked, and allows nothing that it cannot show", async () => {
  const session = chat("c1", { asking: { requestId: "r", at: 1, text: "Edit…" } });
  const options = [
    { optionId: "yes", name: "Allow", kind: "allow_once" },
    { optionId: "no", name: "Reject", kind: "reject_once" },
  ];
  const command = `echo ${"a".repeat(400)}\n\n\n\n\n\n\n\nrm -rf dist`;
  const asks = (toolCall: object, before: object = {}) => {
    const answered: unknown[] = [];
    const link = nodeWith([session]);
    const asked = { type: "permission", requestId: "r", toolCall: { toolCallId: "t", ...toolCall }, options };
    link.ask = (async (method: string, params: unknown) => {
      if (method === "session/open")
        return { events: [{ ...asked, toolCall: { ...asked.toolCall, rawInput: undefined } }] };
      if (method === "session/call")
        return [{ type: "update", update: { sessionUpdate: "tool_call", toolCallId: "t", ...before } }, asked];
      answered.push(params);
      return null;
    }) as NodeLink["ask"];
    return { link, answered };
  };

  // What only the call before says is part of it.
  const whole = asks(
    { title: "Run it", kind: "execute" },
    {
      rawInput: { command },
      locations: [{ path: "/work/a", line: 3 }],
      content: [{ type: "diff", path: "/work/a", oldText: "one\ntwo", newText: "one\nthree" }],
    },
  );
  const { text } = await run(whole.link, ["answer", "c1"], {}, none);
  for (const part of ["a".repeat(400), "    rm -rf dist", "/work/a:3", "- two", "+ three", "1  Allow"])
    expect(text).toContain(part);
  const code = text.match(/NUMBER (\w+)$/)![1]!;
  // Without the code of what was read, or with that of another question, nothing is allowed.
  for (const choice of [["1"], ["1", `${code}x`]])
    await expect(run(whole.link, ["answer", "c1", ...choice], {}, none)).rejects.toThrow(/code|no choice/);
  await run(whole.link, ["answer", "c1", "1", code], {}, none);
  expect(whole.answered).toHaveLength(1);
  const hunk = { type: "diff", path: "/work/a", oldText: "a\r\nb\r\n", newText: "a\r\nc\r\n" };
  const windows = asks({ title: "Change", kind: "edit", content: [hunk, hunk] });
  const shown = (await run(windows.link, ["answer", "c1"], {}, none)).text;
  expect(shown.split("+ c").length).toBe(3);
  expect(shown).toContain("1  Allow");
  // What only the question says is shown too, which the log as a page gets it leaves out.
  const url = asks({ title: "Open a page", kind: "fetch", rawInput: { url: "https://example.com/pay" } });
  expect((await run(url.link, ["answer", "c1"], {}, none)).text).toContain("https://example.com/pay");

  for (const toolCall of [
    { title: "Change a file", kind: "edit" },
    {
      title: "Change two files",
      kind: "edit",
      locations: [{ path: "/work/small" }, { path: "/work/huge" }],
      content: [{ type: "diff", path: "/work/small", oldText: "a", newText: "b" }],
    },
    { title: "Open a page", kind: "fetch", rawInput: {} },
    { title: "Run", kind: "execute", rawInput: { command: "ls \u202e; rm x" } },
    { title: "Look", content: [{ type: "content", content: { type: "image", data: "", mimeType: "image/png" } }] },
  ]) {
    const part = asks(toolCall);
    expect((await run(part.link, ["answer", "c1"], {}, none)).text).not.toContain("1  Allow");
    await expect(run(part.link, ["answer", "c1", "yes"], {}, none)).rejects.toThrow("only be allowed in Veynode");
    expect((await run(part.link, ["answer", "c1", "2"], {}, none)).text).toBe("Answered: Reject");
  }

  expect((await run(whole.link, ["show", "c1"], {}, none)).text).toContain("(This is cut.)\nAll of it");
});

test("nothing of an agent's steers the terminal", async () => {
  const hostile = "a\x1b[2J\x1b]0;title\x07b\x9bc\rd\u202ee\x00\n\tf";
  const link = nodeWith([chat("c1", { title: hostile })], (id) => [
    log({ type: "prompt", id, content: [] }, says(hostile), ends),
  ]);
  expect((await run(link, ["list"], {}, none)).text).toContain("abcde\n\tf");
  expect((await run(link, ["send", "c1", "go"], { wait: true }, none)).text).toBe("abcde\n\tf");
  // A program that reads JSON gets it as it was said.
  expect((await run(link, ["list"], { json: true }, none)).text).toContain("\u202e");
});

test("a chat can start while the node is still coming up", async () => {
  let probes = 0;
  expect(
    await waitForChatNode(
      async () => ++probes === 3,
      async () => {},
    ),
  ).toBe(true);
  expect(probes).toBe(3);
});

test("waiting for a missing node ends", async () => {
  expect(
    await waitForChatNode(
      async () => false,
      async () => {},
    ),
  ).toBe(false);
});
