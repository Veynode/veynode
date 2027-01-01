/**
 * What one subagent says and does, for its tab. Claude Code keeps a transcript of each of its own, which has all of it.
 * For every other agent, and without one, it is what the log of the session has under the call that started it.
 */
import { lstat, readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import {
  type ContentBlock,
  type Params,
  pictureName,
  type SessionEvent,
  type SubagentTalk,
  type ToolCallUpdate,
  withoutPicture,
  type Workflow,
  type WorkflowAgent,
} from "@veynode/protocol";
import { beginning } from "@veynode/protocol/printed";

import { claudeProject, claudeSessions } from "./claude-elsewhere";
import { seqBefore, Transcript } from "./claude-transcript";
import { firstIndex } from "./first-index";
import type { Log } from "./log";
import { callIn, callOf, joined, outline, parentOf } from "./outline";
import { withoutPictures } from "./pictures";
import type { TaskBoard } from "./task-board";

export type Source = {
  sessionId: string;
  cwd: string;
  log: Log;
  /** Its ids in the agents that work or worked in it. */
  ids: string[];
  board: Pick<TaskBoard, "taskOf" | "agentOf" | "workflowOf">;
  clean: <T>(said: T) => T;
};

type Who = Pick<Params<"session/subagent">, "call" | "agent">;
type State = SubagentTalk["state"];
type Json = Record<string, unknown>;
type Image = Extract<ContentBlock, { type: "image" }>;

const record = (value: unknown): Json => (value !== null && typeof value === "object" ? (value as Json) : {});
const text = (value: unknown): string | undefined => (typeof value === "string" && value !== "" ? value : undefined);

const LONGEST = 20_000;
const cut = (said: string | undefined): string | undefined =>
  said && said.length > LONGEST ? `${beginning(said, LONGEST)}…` : said;

/** One that was written to so lately, and of which nothing else is known, still works. */
const LATELY_MS = 60_000;

/** The ids of agents, runs and sessions that may be part of a path. */
const NAME = /^[\w-]+$/;

const isFolder = async (path: string) => (await lstat(path).catch(() => undefined))?.isDirectory() === true;
const isFile = async (path: string) => (await lstat(path).catch(() => undefined))?.isFile() === true;
const namesIn = (path: string) => readdir(path).catch(() => [] as string[]);

async function jsonIn(path: string): Promise<Json | undefined> {
  if (!(await isFile(path))) return undefined;
  try {
    return record(JSON.parse(await readFile(path, "utf8")));
  } catch {
    // It is being written.
    return undefined;
  }
}

/** The `subagents` folder of a session, when that is one and no link. */
async function subagentsIn(project: string, id: string): Promise<string | undefined> {
  if (!NAME.test(id) || !(await isFolder(join(project, id)))) return undefined;
  const folder = join(project, id, "subagents");
  return (await isFolder(folder)) ? folder : undefined;
}

/** Those of the session's own conversations. */
async function ownFolders({ cwd, ids }: Source): Promise<string[]> {
  const projects = claudeSessions();
  const folder = await claudeProject(cwd);
  const all: string[] = [];
  for (const id of ids) {
    const here = folder === undefined ? undefined : await subagentsIn(join(projects, folder), id);
    if (here) all.push(here);
    // It may have begun in another folder.
    else
      for (const other of await namesIn(projects)) {
        const there = await subagentsIn(join(projects, other), id);
        if (there) {
          all.push(there);
          break;
        }
      }
  }
  return all;
}

/**
 * Those of the other conversations of the same folder. What a chat that was forked, gone back in or cleared did before is
 * there. Only asked for what its own log has: the id of a call or of a run is one of a kind.
 */
async function otherFolders({ cwd, ids }: Source): Promise<string[]> {
  const folder = await claudeProject(cwd);
  if (folder === undefined) return [];
  const project = join(claudeSessions(), folder);
  const others = (await namesIn(project)).filter((id) => !ids.includes(id));
  return (await Promise.all(others.map((id) => subagentsIn(project, id)))).filter((one) => one !== undefined);
}

/** A folder of subagents, and those of the workflows in it. */
async function withWorkflows(folder: string): Promise<string[]> {
  const runs = join(folder, "workflows");
  if (!(await isFolder(runs))) return [folder];
  const all = (await namesIn(runs)).filter((name) => NAME.test(name)).map((name) => join(runs, name));
  return [folder, ...(await Promise.all(all.map(async (path) => ((await isFolder(path)) ? path : [])))).flat()];
}

type Found = { path: string; agentId: string; meta: Json };

const metaPath = (transcript: string) => transcript.replace(/\.jsonl$/, ".meta.json");

async function at(folder: string, agentId: string): Promise<Found | undefined> {
  const path = join(folder, `agent-${agentId}.jsonl`);
  if (!NAME.test(agentId) || !(await isFile(path))) return undefined;
  return { path, agentId, meta: (await jsonIn(metaPath(path))) ?? {} };
}

/** The call that launched each agent, by its meta file: that never changes. */
const launches = new Map<string, string>();

async function launchedBy(folders: string[], call: string): Promise<Found | undefined> {
  for (const own of folders)
    for (const folder of await withWorkflows(own))
      for (const name of await namesIn(folder)) {
        const agentId = /^agent-(.+)\.meta\.json$/.exec(name)?.[1];
        if (!agentId) continue;
        const path = join(folder, name);
        let launch = launches.get(path);
        // One of a workflow has none, and is read again.
        if (launch === undefined) launch = text((await jsonIn(path))?.toolUseId);
        if (launch !== undefined) launches.set(path, launch);
        if (launch !== call) continue;
        const found = await at(folder, agentId);
        if (found) return found;
      }
  return undefined;
}

/** What the log says of a call. */
type Call = {
  at: number;
  tool: string | undefined;
  input: Json;
  status: string | undefined;
  statusAt: number | undefined;
  stopped: boolean;
  text: string;
  seq: number;
};

function callFrom(log: Log, toolCallId: string): Call | undefined {
  const about = log.about(toolCallId);
  const [first] = about;
  if (!first) return undefined;
  const call: Call = {
    at: first.at,
    seq: first.seq,
    tool: undefined,
    input: {},
    status: undefined,
    statusAt: undefined,
    stopped: false,
    text: "",
  };
  for (const event of about) {
    const said = callIn(event);
    if (!said) continue;
    const meta = record(said._meta);
    call.tool = text(record(meta.claudeCode).toolName) ?? call.tool;
    call.input = { ...call.input, ...record(said.rawInput) };
    if (said.status) [call.status, call.statusAt] = [said.status, event.at];
    if (record(meta.veynode).stopped) call.stopped = true;
    const content = (said.content ?? []).flatMap((part) =>
      part.type === "content" && part.content.type === "text" ? [part.content.text] : [],
    );
    if (content.length > 0) call.text = content.join("\n");
  }
  return call;
}

/** The workflow that a call started, as it goes, or as the log last had it. */
function workflowFrom({ board, log }: Source, call: string): Workflow | undefined {
  const live = board.workflowOf(call);
  if (live) return live;
  return log
    .about(call)
    .flatMap((event) => (record(record(callIn(event)?._meta).veynode).workflow as Workflow | undefined) ?? [])
    .at(-1);
}

const runIn = (log: Log, call: string): string | undefined =>
  /(?:Run ID: |workflows[\\/]+)(wf_[\w-]+)/.exec(JSON.stringify(log.about(call)))?.[1];

/**
 * The transcript of one agent of a workflow. Claude Code ties its number to its id in what it says while the workflow
 * runs, and in the file it writes of the run. Without both it is the one the journal of the run has started by that label
 * in that phase, if that is one alone.
 */
async function workflowAgent(source: Source, call: string, agent: number): Promise<Found | undefined> {
  if (source.log.about(call).length === 0) return undefined;
  const run = runIn(source.log, call);
  let agentId = source.board.agentOf(call, agent)?.agentId;
  const workflow = workflowFrom(source, call);
  const its = workflow?.agents.find((one) => one.id === agent);
  const phase = (one: WorkflowAgent) => workflow?.phases.find(({ id }) => id === one.phase)?.title;
  for (const folders of [await ownFolders(source), await otherFolders(source)]) {
    for (const folder of folders) {
      const runs = join(folder, "workflows");
      if (!run || !(await isFolder(runs)) || !(await isFolder(join(runs, run)))) continue;
      if (!agentId) {
        const kept = await jsonIn(join(dirname(folder), "workflows", `${run}.json`));
        const entry = (Array.isArray(kept?.workflowProgress) ? kept.workflowProgress : [])
          .map(record)
          .find((one) => one.type === "workflow_agent" && one.index === agent);
        agentId = text(entry?.agentId);
      }
      const alone = its && workflow!.agents.filter((one) => one.label === its.label && phase(one) === phase(its));
      if (!agentId && alone?.length === 1) {
        const started = new Set<string>();
        const journal = join(runs, run, "journal.jsonl");
        for (const line of (await isFile(journal)) ? (await readFile(journal, "utf8")).split("\n") : []) {
          if (!line.includes('"started"')) continue;
          try {
            const said = record(JSON.parse(line));
            if (said.type === "started" && said.label === its!.label && said.phase === phase(its!))
              started.add(String(said.agentId));
          } catch {
            // A line that is not whole yet.
          }
        }
        if (started.size === 1) [agentId] = started;
      }
    }
    if (!agentId) continue;
    for (const folder of folders)
      for (const one of await withWorkflows(folder)) {
        const found = await at(one, agentId);
        if (found) return found;
      }
  }
  return undefined;
}

/** Where each was found, or since when one was not: a page asks every moment, and looking takes the folders through. */
const places = new Map<string, Found | { missed: number }>();
const MISSED_MS = 3000;

async function transcriptOf(source: Source, who: Who): Promise<Found | undefined> {
  const key = JSON.stringify([source.sessionId, who.call, who.agent]);
  const known = places.get(key);
  if (known && "path" in known && (await isFile(known.path))) {
    return { ...known, meta: (await jsonIn(metaPath(known.path))) ?? known.meta };
  }
  // Also not for as long as a clock was put back.
  if (known && "missed" in known && Math.abs(Date.now() - known.missed) < MISSED_MS) return undefined;
  const found = await search(source, who);
  places.set(key, found ?? { missed: Date.now() });
  if (places.size > 500) places.delete(places.keys().next().value!);
  return found;
}

async function search(source: Source, { call, agent }: Who): Promise<Found | undefined> {
  if (agent !== undefined) return workflowAgent(source, call, agent);
  const own = await launchedBy(await ownFolders(source), call);
  if (own) return own;
  const tool = callFrom(source.log, call)?.tool;
  return tool === "Agent" || tool === "Task" ? launchedBy(await otherFolders(source), call) : undefined;
}

/** The ones looked at last: what is known of them is not read again. */
const transcripts = new Map<string, Transcript>();

async function open(path: string): Promise<Transcript> {
  const transcript = transcripts.get(path) ?? new Transcript(path);
  transcripts.delete(path);
  transcripts.set(path, transcript);
  if (transcripts.size > 8) transcripts.delete(transcripts.keys().next().value!);
  await transcript.update();
  return transcript;
}

/** The pictures that went to a page by their names: where each is. */
const pictures = new Map<string, { path: string; at: number; cached?: { stamp: string; image: WeakRef<Image> } }>();
const MOST_PICTURES = 5000;

/** Larger pictures go by their names, as those of the log, and are read again when a page asks for one. */
function named(events: SessionEvent[], sessionId: string, path: string): SessionEvent[] {
  return events.map((event) => {
    const told = (block: ContentBlock) => {
      const short = withoutPicture(block);
      if (short !== block && block.type === "image") {
        const line = Math.floor((event.seq - 1) / seqBefore(1));
        pictures.set(`${sessionId} ${pictureName(block.data)}`, { path, at: line });
        if (pictures.size > MOST_PICTURES) pictures.delete(pictures.keys().next().value!);
      }
      return short;
    };
    if (event.type === "prompt") return { ...event, content: event.content.map(told) };
    if (event.type !== "update") return event;
    const { content } = event.update as ToolCallUpdate;
    if (!Array.isArray(content)) return event;
    const short = content.map((part) => (part.type === "content" ? { ...part, content: told(part.content) } : part));
    return { ...event, update: { ...event.update, content: short } as typeof event.update };
  });
}

/** A picture of a transcript, by the name a page has of it. */
export async function subagentPicture(sessionId: string, name: string): Promise<Image | undefined> {
  const where = pictures.get(`${sessionId} ${name}`);
  if (!where) return undefined;
  const find = (value: unknown): Image | undefined => {
    const { type, source, media_type, data } = record(value);
    if (type === "base64" && text(data) && pictureName(data as string) === name)
      return { type: "image", data: data as string, mimeType: String(media_type) };
    if (type === "image" && source) return find(source);
    if (value === null || typeof value !== "object") return undefined;
    for (const one of Object.values(value)) {
      const found = find(one);
      if (found) return found;
    }
    return undefined;
  };
  // Check the transcript on each request, but do not parse the same large line for every part.
  const transcript = await open(where.path);
  const { stamp } = transcript;
  const cached = where.cached?.stamp === stamp ? where.cached.image.deref() : undefined;
  if (cached) return cached;
  const image = find(await transcript.line(where.at));
  if (image) where.cached = { stamp, image: new WeakRef(image) };
  return image;
}

export async function subagentTalk(source: Source, params: Params<"session/subagent">): Promise<SubagentTalk> {
  const found = await transcriptOf(source, params);
  const talk = found
    ? await fromTranscript(source, params, found)
    : params.agent === undefined
      ? fromLog(source, params)
      : fromWorkflow(source, params, params.agent);
  return source.clean(talk);
}

export async function subagentCall(source: Source, params: Params<"session/subagent_call">): Promise<SessionEvent[]> {
  const found = await transcriptOf(source, params);
  if (found) {
    const events = await (await open(found.path)).call(params.toolCallId);
    if (events.length > 0) return named(source.clean(events), source.sessionId, found.path);
  }
  const from = { events: source.log, session: { cwd: source.cwd } };
  return source.clean(withoutPictures(callOf(source.log, params.toolCallId), from));
}

type Status = Pick<SubagentTalk, "state" | "task" | "endedAt">;

/** How it stands, by its background task, by the call that started it, or else by what it wrote last. */
function statusOf(
  { board, log }: Source,
  call: string,
  one: Call | undefined,
  found?: { agentId: string; meta: Json; transcript: Transcript },
): Status {
  const task = board.taskOf(call, found?.agentId);
  if (task?.running) return { state: "running", ...(task.running.canStop && { task: task.id }) };
  if (task?.ended) return { state: task.ended.how, endedAt: task.ended.endedAt };
  const final: State | undefined = one?.stopped
    ? "stopped"
    : one?.status === "completed" || one?.status === "failed"
      ? one.status
      : undefined;
  // The call of one in the background ends as soon as that has started.
  const isBeside = one?.input.run_in_background === true || /Async agent launched/.test(one?.text ?? "");
  if (one && !isBeside) {
    if (final) return { state: final, endedAt: one.statusAt };
    const failed = log.last(["error"]);
    return {
      state: log.isRunning(call) || failed === undefined || log.seqOf(failed) < one.seq ? "running" : "stopped",
    };
  }
  if (!found) return { state: "stopped" };
  const { transcript, meta } = found;
  if (transcript.end) return { state: transcript.end };
  if (meta.stoppedByUser === true) return { state: "stopped" };
  if (meta.finished === true) return { state: "completed" };
  return { state: Date.now() - (transcript.endedAt ?? 0) < LATELY_MS ? "running" : "stopped" };
}

async function fromTranscript(
  source: Source,
  { call, agent, after, before }: Params<"session/subagent">,
  { path, agentId, meta }: Found,
): Promise<SubagentTalk> {
  const transcript = await open(path);
  const [, key, place] = /^t:(.+):(\d+)$/.exec(before ?? after ?? "") ?? [];
  const isSame = key === `${agentId}:${transcript.key}` && Number(place) <= transcript.size;
  const cursor = (offset: number) => `t:${agentId}:${transcript.key}:${offset}`;
  // Somebody else may have it read on meanwhile: this answer ends here.
  const { size } = transcript;
  const next = cursor(size);
  const news = after !== undefined && isSame ? await transcript.after(Number(place), size) : undefined;
  let events: SessionEvent[];
  let earlier: number | undefined;
  if (news) {
    events = news.events;
  } else {
    const part = await transcript.part(before !== undefined && isSame ? Number(place) : size);
    ({ events, earlier } = part);
  }
  // Who asked for what came since, or for the part before, of a file that is another one now.
  const anew = (after !== undefined && !news) || (before !== undefined && !isSame);
  const told = joined(outline(events, news ? seqBefore(Number(place)) : 0));

  const agentOf = agent === undefined ? undefined : workflowFrom(source, call)?.agents.find(({ id }) => id === agent);
  const workflow = agent === undefined ? undefined : workflowFrom(source, call);
  const heard = agent === undefined ? source.board.taskOf(call, agentId)?.said : source.board.agentOf(call, agent);
  const one = agent === undefined ? callFrom(source.log, call) : undefined;
  const status: Status = agentOf
    ? { state: stateOfAgent(agentOf, workflow!) }
    : statusOf(source, call, one, { agentId, meta, transcript });
  return {
    events: named(source.clean(told), source.sessionId, path),
    next,
    ...(earlier !== undefined && { earlier: cursor(earlier) }),
    ...(anew && { anew: true as const }),
    ...status,
    startedAt: transcript.startedAt,
    ...(status.state !== "running" && { endedAt: status.endedAt ?? transcript.endedAt }),
    type: text(meta.agentType) ?? heard?.type,
    model: transcript.model ?? heard?.model ?? text(meta.model),
    asked: cut(transcript.asked ?? text(one?.input.prompt) ?? heard?.asked),
    used:
      heard?.used ??
      (agentOf?.tokens !== undefined
        ? { tokens: agentOf.tokens, tools: agentOf.tools ?? transcript.tools }
        : { tokens: transcript.tokens, tools: transcript.tools }),
  };
}

const stateOfAgent = ({ state }: WorkflowAgent, { status }: Workflow): State =>
  state === "done" ? "completed" : state === "failed" ? "failed" : status === "running" ? "running" : "stopped";

/** Of an agent of a workflow without a transcript only the beginning of what it was asked and answered is known. */
function fromWorkflow(source: Source, { call, after }: Params<"session/subagent">, agent: number): SubagentTalk {
  const workflow = workflowFrom(source, call);
  const one = workflow?.agents.find(({ id }) => id === agent);
  if (!workflow || !one) throw new Error("This agent is not in the chat any more");
  const heard = source.board.agentOf(call, agent);
  const { seq, at: time } = callFrom(source.log, call) ?? { seq: 1, at: workflow.startedAt };
  const events: SessionEvent[] = [];
  if (heard?.asked) events.push({ seq, at: time, type: "prompt", content: [{ type: "text", text: heard.asked }] });
  if (heard?.answer)
    events.push({
      seq: seq + 1,
      at: time,
      type: "update",
      update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: heard.answer } },
    });
  const next = `k:${Bun.hash(JSON.stringify(events)).toString(36)}`;
  const isSame = after === next;
  return {
    events: isSame ? [] : events,
    next,
    ...(after !== undefined && !isSame && { anew: true as const }),
    state: stateOfAgent(one, workflow),
    model: heard?.model,
    asked: heard?.asked,
    ...(one.tokens !== undefined && { used: { tokens: one.tokens, tools: one.tools ?? 0 } }),
  };
}

/** Where in the log the entries under a call are, as far as it was looked through. */
type Under = {
  next: number;
  calls: Map<string, number[]>;
  entries: { at: number; id: string | undefined }[];
};

const under = new WeakMap<Log, Map<string, Under>>();

/** So many entries are a part of what the log has. */
const MOST_ENTRIES = 150;

function entriesUnder(log: Log, call: string, from: number): Under {
  let calls = under.get(log);
  if (!calls) under.set(log, (calls = new Map()));
  let known = calls.get(call);
  if (!known) calls.set(call, (known = { next: log.indexOf(from), calls: new Map(), entries: [] }));
  const children = known.calls;
  for (const { from: start, end, parent, id } of log.nested(known.next)) {
    if (id === call) continue;
    let positions = id === undefined ? undefined : children.get(id);
    if (!positions) {
      if (parent === undefined || (parent !== call && !children.has(parent))) continue;
      if (id !== undefined) children.set(id, (positions = []));
    }
    for (let at = Math.max(start, known.next); at < end; at++) {
      positions?.push(known.entries.length);
      known.entries.push({ at, id });
    }
  }
  known.next = log.length;
  return known;
}

/** Without the parent that says it is this subagent's. */
function ownOf(call: string) {
  return (event: SessionEvent): SessionEvent => {
    if (event.type !== "update" || parentOf(event.update as ToolCallUpdate) !== call) return event;
    const { claudeCode, ...meta } = record((event.update as ToolCallUpdate)._meta);
    const { parentToolUseId: _, ...rest } = record(claudeCode);
    const _meta = { ...meta, ...(Object.keys(rest).length > 0 && { claudeCode: rest }) };
    return { ...event, update: { ...event.update, _meta } as typeof event.update };
  };
}

function fromLog(source: Source, { call, after, before }: Params<"session/subagent">): SubagentTalk {
  const { log } = source;
  const one = callFrom(log, call);
  if (!one) throw new Error("This step is not in the chat any more");
  const { entries, calls } = entriesUnder(log, call, one.seq);
  const [, since] = /^l:(\d+)$/.exec(after ?? "") ?? [];
  const [, until] = /^l:(\d+)$/.exec(before ?? "") ?? [];
  const first = (seq: number) => firstIndex(entries, ({ at }) => log.seqOf(at) >= seq);
  const end = until === undefined ? entries.length : first(Number(until));
  let start = since === undefined ? Math.max(0, end - MOST_ENTRIES) : first(Number(since) + 1);
  const which: number[] = [];
  if (since === undefined) {
    // A page never starts in the middle of a call.
    for (let i = end - 1; i >= start; i--) start = Math.min(start, calls.get(entries[i]!.id ?? "")?.[0] ?? start);
  } else {
    // Only calls that continued in this batch need their previous entries.
    const ids = new Set<string>();
    for (let i = start; i < end; i++) {
      const { id } = entries[i]!;
      if (id !== undefined) ids.add(id);
    }
    for (const id of ids) {
      for (const i of calls.get(id)!) {
        if (i >= start) break;
        which.push(entries[i]!.at);
      }
    }
    which.sort((a, b) => a - b);
  }
  for (let i = start; i < end; i++) which.push(entries[i]!.at);
  const read = [...log.selected(which)];
  const asked = cut(text(one.input.prompt) ?? (one.tool === undefined ? text(one.text) : undefined));
  const isBegun = since === undefined && start === 0;
  if (isBegun && asked)
    read.unshift({ seq: one.seq, at: one.at, type: "prompt", content: [{ type: "text", text: asked }] });
  const told = joined(outline(read, since === undefined ? 0 : Number(since))).map(ownOf(call));
  const heard = source.board.taskOf(call)?.said;
  const status = statusOf(source, call, one);
  return {
    events: withoutPictures(told, { events: log, session: { cwd: source.cwd } }),
    next: `l:${log.seq}`,
    ...(since === undefined && start > 0 && { earlier: `l:${log.seqOf(entries[start]!.at)}` }),
    // A cursor of a transcript that is not there any more.
    ...(after !== undefined && since === undefined && { anew: true as const }),
    ...status,
    startedAt: one.at,
    type: text(one.input.subagent_type) ?? heard?.type,
    model: heard?.model,
    asked,
    used: heard?.used,
  };
}
