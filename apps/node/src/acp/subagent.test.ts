import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { pictureName, type SessionEntry, type SessionEvent, type SubagentTalk } from "@veynode/protocol";

import { claudeProject } from "./claude-elsewhere";
import { Transcript } from "./claude-transcript";
import { Log } from "./log";
import { type Source, subagentPicture, subagentTalk } from "./subagent";

let home: string;
let session: string;
let source: Source;
let tasks: ReturnType<Source["board"]["taskOf"]>;

const before = process.env.CLAUDE_CONFIG_DIR;

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), "veynode-subagent-"));
  process.env.CLAUDE_CONFIG_DIR = home;
  // Each test its own: what was read is remembered by where it is.
  session = join(home, "projects", (await claudeProject("/work"))!, "s1");
  mkdirSync(join(session, "subagents"), { recursive: true });
  tasks = undefined;
  source = {
    sessionId: "chat",
    cwd: "/work",
    log: new Log(join(home, "log.jsonl")),
    ids: ["s1"],
    board: { taskOf: () => tasks, agentOf: () => undefined, workflowOf: () => undefined },
    clean: (said) => said,
  };
});

afterEach(() => {
  setSystemTime();
  rmSync(home, { recursive: true, force: true });
  if (before === undefined) delete process.env.CLAUDE_CONFIG_DIR;
  else process.env.CLAUDE_CONFIG_DIR = before;
});

const log = (entry: SessionEntry) => source.log.add({ seq: source.log.seq + 1, at: 1000, ...entry } as SessionEvent);
const update = (said: object) => log({ type: "update", update: said } as SessionEntry);

const line = (type: "user" | "assistant", content: unknown, more: object = {}) =>
  `${JSON.stringify({ type, timestamp: "2026-01-01T00:00:00Z", cwd: "/work", message: { role: type, content }, ...more })}\n`;
const says = (text: string) => line("assistant", [{ type: "text", text }], { uuid: text });
const calls = (id: string, name: string, input: object) => line("assistant", [{ type: "tool_use", id, name, input }]);
const result = (id: string, content: unknown, more: object = {}) =>
  line("user", [{ type: "tool_result", tool_use_id: id, content, ...more }]);

function transcript(lines: string[], call = "toolu_1", folder = join(session, "subagents"), id = "a1"): string {
  const path = join(folder, `agent-${id}.jsonl`);
  writeFileSync(path, lines.join(""));
  writeFileSync(join(folder, `agent-${id}.meta.json`), JSON.stringify({ toolUseId: call, agentType: "Explore" }));
  return path;
}

const ask = (more: { after?: string | undefined; before?: string | undefined; agent?: number; call?: string } = {}) =>
  subagentTalk(source, { sessionId: "chat", call: "toolu_1", ...more });

/** What the talk says, in a few words. */
const told = ({ events }: SubagentTalk) =>
  events.map((event) => {
    if (event.type === "prompt")
      return `> ${event.content.map((one) => (one.type === "text" ? one.text : one.type)).join()}`;
    if (event.type !== "update") return event.type;
    const said = event.update as { sessionUpdate: string; content?: any; toolCallId?: string; status?: string };
    return said.toolCallId
      ? `${said.sessionUpdate === "tool_call" ? "call" : "done"} ${said.toolCallId} ${said.status}`
      : said.content.text;
  });

test("a transcript is the talk of the log, without the harness's own", async () => {
  transcript([
    line("user", "Look around"),
    `${JSON.stringify({ type: "attachment", attachment: { type: "environment" } })}\n`,
    `${JSON.stringify({ type: "api-request", messages: [{ type: "user" }] })}\n`,
    line("user", "<system-reminder>\nReport.\n</system-reminder>", { isMeta: true }),
    line("assistant", [{ type: "thinking", thinking: "Hm" }]),
    says("I look."),
    calls("b", "Bash", { command: "ls" }),
    result("b", "Exit code 2\nno", { is_error: true }),
    calls("e", "Edit", { file_path: "/work/a.ts", old_string: "1", new_string: "2" }),
    result("e", "Done"),
    calls("r", "Read", { file_path: "/work/a.png" }),
    result("r", [{ type: "image", source: { type: "base64", media_type: "image/png", data: "AAAA" } }]),
    `${JSON.stringify({ type: "attachment", attachment: { type: "queued_command", prompt: "And the tests", origin: { kind: "coordinator" } } })}\n`,
  ]);
  const talk = await ask();
  expect(told(talk)).toEqual([
    "> Look around",
    "Hm",
    "I look.",
    "call b in_progress",
    "done b failed",
    "call e in_progress",
    "done e completed",
    "call r in_progress",
    "done r completed",
    "> And the tests",
  ]);
  const about = (id: string) =>
    talk.events.flatMap((event: any) => (event.update?.toolCallId === id ? event.update : []));
  expect(about("b")[1]._meta).toEqual({
    terminal_output: { data: "Exit code 2\nno" },
    terminal_exit: { exit_code: 2 },
  });
  expect(about("e")[0].content).toEqual([{ type: "diff", path: "/work/a.ts", oldText: "1", newText: "2" }]);
  expect(about("r")[1].content[0].content).toMatchObject({ type: "image", data: "AAAA" });
  expect(talk).toMatchObject({ asked: "Look around", type: "Explore" });
});

test("a picture crossing several reads is found until its transcript is replaced", async () => {
  const data = "A".repeat(2 * 1024 * 1024);
  const image = line("user", [{ type: "image", source: { type: "base64", media_type: "image/png", data } }]);
  const path = transcript([line("user", "Go"), image, says("Done")]);
  const talk = await ask();
  expect(told(talk)).toEqual(["> Go", "> image", "Done"]);
  const read = () => subagentPicture(source.sessionId, pictureName(data));
  expect((await read())?.data === data).toBe(true);
  expect((await read())?.data === data).toBe(true);
  writeFileSync(path, line("user", "Go"));
  expect(await read()).toBeUndefined();
});

test("a line that is not whole waits, and then only what is new comes, with the call of its result", async () => {
  const path = transcript([line("user", "Go"), calls("b", "Bash", { command: "ls" })]);
  const half = result("b", "a.ts");
  appendFileSync(path, half.slice(0, 20));
  const first = await ask();
  expect(told(first)).toEqual(["> Go", "call b in_progress"]);
  appendFileSync(path, half.slice(20));
  const then = await ask({ after: first.next });
  expect(told(then)).toEqual(["done b completed"]);
  expect(then.anew).toBeUndefined();
  expect(then.events[0]!.seq).toBeGreaterThan(first.events.at(-1)!.seq);
  expect(told(await ask({ after: then.next }))).toEqual([]);
});

test("a long one comes in parts, none of which begins between a call and its result", async () => {
  const many = Array.from({ length: 200 }, (_, i) => says(`${i}`));
  // The last part would begin between the two.
  const call = calls("b", "Bash", { command: "ls" });
  transcript([...many.slice(0, 40), call, ...many.slice(40, 60), result("b", "a"), ...many.slice(60)]);
  const last = await ask();
  expect(last.earlier).toBeDefined();
  const first = await ask({ before: last.earlier });
  expect(first.earlier).toBeUndefined();
  const all = [...first.events, ...last.events];
  expect(all.length).toBe(202);
  expect(all.every((event, i) => i === 0 || event.seq > all[i - 1]!.seq)).toBe(true);
  expect(told(last).slice(0, 2)).toEqual(["call b in_progress", "40"]);
});

test("another file in its place is begun anew", async () => {
  transcript([line("user", "Go"), says("one")]);
  const first = await ask();
  transcript([line("user", "Another"), says("two"), says("three")]);
  const then = await ask({ after: first.next });
  expect(then.anew).toBe(true);
  expect(told(then)).toEqual(["> Another", "two", "three"]);
});

test("an agent of a workflow is found by its number, and by its label only when that is one alone", async () => {
  const run = join(session, "subagents", "workflows", "wf_1");
  mkdirSync(run, { recursive: true });
  mkdirSync(join(session, "workflows"));
  transcript([line("user", "First")], "x", run, "one");
  transcript([line("user", "Second")], "y", run, "two");
  const agents = [1, 2].map((id) => ({ id, label: "check", state: "done", phase: 1 }));
  const workflow = { toolCallId: "toolu_1", status: "completed", phases: [{ id: 1, title: "Find" }], agents };
  update({ sessionUpdate: "tool_call", toolCallId: "toolu_1", _meta: { veynode: { workflow } } });
  update({
    sessionUpdate: "tool_call_update",
    toolCallId: "toolu_1",
    content: [{ type: "content", content: { type: "text", text: "Run ID: wf_1" } }],
  });
  const started = (agentId: string) => JSON.stringify({ type: "started", label: "check", phase: "Find", agentId });
  writeFileSync(join(run, "journal.jsonl"), `${started("one")}\n${started("two")}\n`);
  // Two of one label in one phase: which is which cannot be told.
  setSystemTime(new Date(2026, 0, 1));
  expect(told(await ask({ agent: 2 }))).toEqual([]);
  setSystemTime(new Date(2026, 0, 2));
  const workflowProgress = [{ type: "workflow_agent", index: 2, agentId: "two" }];
  writeFileSync(join(session, "workflows", "wf_1.json"), JSON.stringify({ workflowProgress }));
  expect(told(await ask({ agent: 2 }))).toEqual(["> Second"]);
});

test("without a transcript it is what the log has under the call, with the deeper ones under theirs", async () => {
  const under = (parent: string) => ({ claudeCode: { parentToolUseId: parent } });
  update({ sessionUpdate: "tool_call", toolCallId: "toolu_1", status: "in_progress", content: [] });
  update({ sessionUpdate: "tool_call", toolCallId: "other", status: "completed" });
  update({ sessionUpdate: "tool_call", toolCallId: "sub", status: "in_progress", _meta: under("toolu_1") });
  update({ sessionUpdate: "tool_call", toolCallId: "deep", status: "completed", _meta: under("sub") });
  const first = await ask();
  expect(told(first)).toEqual(["call sub in_progress", "call deep completed"]);
  expect(first.events.map((event: any) => event.update._meta?.claudeCode?.parentToolUseId)).toEqual([undefined, "sub"]);
  expect(first.state).toBe("running");
  update({ sessionUpdate: "tool_call_update", toolCallId: "sub", status: "completed" });
  expect(told(await ask({ after: first.next }))).toEqual(["done sub completed"]);
});

test("a run of subagent text can grow after a page has read its beginning", async () => {
  update({ sessionUpdate: "tool_call", toolCallId: "toolu_1", status: "in_progress" });
  const say = (text: string) =>
    update({
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text },
      _meta: { claudeCode: { parentToolUseId: "toolu_1" } },
    });
  say("first");
  const first = await ask();
  say("second");
  say(" third");
  const next = await ask({ after: first.next });
  expect(told(next)).toEqual(["second third"]);
  expect(told(await ask({ after: next.next }))).toEqual([]);
});

test("a call gets each result once, including multiple results per line and later additions", async () => {
  const block = (content: string) => ({ type: "tool_result", tool_use_id: "r", content });
  const path = transcript([calls("r", "Read", {}), line("user", [block("a"), block("b")]), says("Other")]);
  const file = new Transcript(path);
  await file.update();
  const first = await file.call("r");
  expect(first).toHaveLength(3);
  appendFileSync(path, result("r", "c"));
  await file.update();
  const all = await file.call("r");
  expect(all).toHaveLength(4);
  expect(all.slice(0, 3)).toEqual(first);
});

test("an agent in the background is not completed just because its call is", async () => {
  update({ sessionUpdate: "tool_call", toolCallId: "toolu_1", rawInput: { run_in_background: true } });
  update({ sessionUpdate: "tool_call_update", toolCallId: "toolu_1", status: "completed" });
  const task = { id: "t1", title: "Look", kind: "agent" as const, canStop: true };
  tasks = { id: "t1", said: undefined, running: task, ended: undefined };
  expect(await ask()).toMatchObject({ state: "running", task: "t1" });
  tasks = undefined;
  setSystemTime(new Date(2026, 0, 1));
  expect((await ask()).state).toBe("stopped");
  setSystemTime(new Date(2026, 0, 2));
  transcript([line("user", "Go"), line("assistant", [{ type: "text", text: "Done" }])]);
  appendFileSync(
    join(session, "subagents", "agent-a1.jsonl"),
    `${JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text: "." }], stop_reason: "end_turn" } })}\n`,
  );
  setSystemTime(new Date(2026, 0, 3));
  expect((await ask()).state).toBe("completed");
});

test("no link is followed, and what the page sends is no path", async () => {
  const outside = join(home, "outside.jsonl");
  writeFileSync(outside, line("user", "Secret"));
  symlinkSync(outside, join(session, "subagents", "agent-a1.jsonl"));
  writeFileSync(join(session, "subagents", "agent-a1.meta.json"), JSON.stringify({ toolUseId: "toolu_1" }));
  await expect(ask()).rejects.toThrow("not in the chat");
  await expect(ask({ call: "../../outside" })).rejects.toThrow("not in the chat");
});

test("what is handed back is what it says, and no call", async () => {
  transcript(
    [
      line("user", "Look around"),
      calls("toolu_h", "SubagentHandback", { message: "Two colours." }),
      result("toolu_h", "Delivered."),
    ],
    "toolu_back",
  );
  const talk = await ask({ call: "toolu_back" });
  expect(told(talk)).toEqual(["> Look around", "Two colours."]);
  expect(talk.state).toBe("completed");
});
