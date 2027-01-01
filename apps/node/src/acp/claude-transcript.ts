/**
 * Reads the transcript of one subagent of Claude Code, `agent-<id>.jsonl`, into the entries that the log of a session has.
 * The file grows while it is read: only what is new is looked at again, and a line that is not whole waits.
 */
import { lstat, open } from "node:fs/promises";
import { isAbsolute, relative, sep } from "node:path";

import {
  type ContentBlock,
  type SessionEntry,
  type SessionEvent,
  stepPicture,
  type ToolCallContent,
  type ToolCallLocation,
  type ToolKind,
} from "@veynode/protocol";

import { firstIndex } from "./first-index";

type Json = Record<string, unknown>;

const record = (value: unknown): Json => (value !== null && typeof value === "object" ? (value as Json) : {});
const text = (value: unknown): string | undefined => (typeof value === "string" && value !== "" ? value : undefined);
const count = (value: unknown): number => (typeof value === "number" ? value : 0);

/** With this a subagent gives its answer: it is shown as what it says, and not as a call. */
const HANDBACK = "SubagentHandback";

/** So much is read at once. */
const CHUNK = 1024 * 1024;
/** A part ends at so many entries, or so much of the file, but never between a call and its result. */
const MOST_EVENTS = 150;
const MOST_BYTES = 3 * 1024 * 1024;
/** Entries of one line have room for so many numbers. */
const PER_LINE = 64;

type Line = {
  at: number;
  length: number;
  events: number;
  /** The calls whose result is in it. */
  results: string[];
};

export type Read = { events: SessionEvent[]; calls: string[] };

export class Transcript {
  #ino = 0;
  /** The first line, by which another file in its place is told. */
  #head = "";
  #scanned = 0;
  #stamp = "";
  #lines: Line[] = [];
  /** By the id of a call: the line that has it, and its tool. */
  #calls = new Map<string, { line: number; name: string; result?: number; more?: number[] }>();
  #reading: Promise<void> | undefined;

  asked: string | undefined;
  model: string | undefined;
  startedAt: number | undefined;
  endedAt: number | undefined;
  tokens = 0;
  tools = 0;
  /** It has said its last word, or the person has stopped it. */
  end: "completed" | "stopped" | undefined;

  constructor(readonly path: string) {}

  /** Another one is in its place. */
  get key(): string {
    return `${this.#ino}.${this.#head}`;
  }

  /** Unlike the page cursor, a cached picture is checked again even after an append. */
  get stamp(): string {
    return this.#stamp;
  }

  get size(): number {
    return this.#scanned;
  }

  update(): Promise<void> {
    return (this.#reading ??= this.#update().finally(() => (this.#reading = undefined)));
  }

  async #update(): Promise<void> {
    const found = await lstat(this.path);
    // A link could lead anywhere.
    if (!found.isFile()) throw new Error("This is no transcript");
    const file = await open(this.path, "r");
    try {
      const head = Buffer.alloc(Math.min(512, found.size));
      await file.read(head, 0, head.length, 0);
      const first = head.indexOf(10);
      // Until the first line is whole there is nothing.
      const now = first < 0 ? "" : Bun.hash(head.subarray(0, first)).toString(36);
      if (found.ino !== this.#ino || found.size < this.#scanned || (this.#scanned > 0 && now && now !== this.#head)) {
        this.#reset();
        this.#ino = found.ino;
      }
      if (now) this.#head = now;
      // A single line can hold a large picture. Scan each chunk once and join only at the newline.
      const rest: Buffer[] = [];
      for (let at = this.#scanned; at < found.size;) {
        const chunk = Buffer.alloc(Math.min(CHUNK, found.size - at));
        const { bytesRead } = await file.read(chunk, 0, chunk.length, at);
        if (bytesRead === 0) break;
        at += bytesRead;
        const bytes = chunk.subarray(0, bytesRead);
        let from = 0;
        for (let end = bytes.indexOf(10); end >= 0; end = bytes.indexOf(10, from)) {
          if (rest.length) {
            rest.push(bytes.subarray(from, end));
            const line = Buffer.concat(rest);
            this.#take(this.#scanned, line.length, line.toString("utf8"));
            rest.length = 0;
          } else this.#take(this.#scanned, end - from, bytes.toString("utf8", from, end));
          this.#scanned = at - bytesRead + end + 1;
          from = end + 1;
        }
        if (from < bytesRead) rest.push(bytes.subarray(from));
      }
      this.#stamp = `${this.key}:${found.size}:${found.mtimeMs}:${found.ctimeMs}`;
    } finally {
      await file.close();
    }
  }

  #reset(): void {
    this.#scanned = 0;
    this.#head = "";
    this.#lines = [];
    this.#calls = new Map();
    this.asked = this.model = this.startedAt = this.endedAt = this.end = undefined;
    this.tokens = this.tools = 0;
  }

  #take(at: number, length: number, line: string): void {
    const said = parse(line);
    if (!said) return;
    // A fork begins with a copy of what its parent did, which is not its own.
    if (isForkStart(said)) {
      this.#lines = [];
      this.#calls = new Map();
      this.asked = this.startedAt = undefined;
      this.tools = 0;
    }
    let handsBack = false;
    for (const block of blocksOf(record(said.message).content))
      if (block.type === "tool_use" && block.name === HANDBACK && text(block.id)) {
        // Its result is left out by this.
        this.#calls.set(block.id as string, { line: this.#lines.length, name: HANDBACK });
        handsBack = true;
      }
    const entries = entriesOf(said, (id) => this.#calls.get(id)?.name);
    if (entries.length === 0) return;
    const time = Date.parse(String(said.timestamp));
    if (!Number.isNaN(time)) {
      this.startedAt ??= time;
      this.endedAt = time;
    }
    const results: string[] = [];
    for (const entry of entries) {
      if (entry.type === "prompt") {
        this.asked ??= entry.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("\n");
        this.end = undefined;
      } else if (entry.type === "update" && entry.update.sessionUpdate === "tool_call") {
        const { toolCallId } = entry.update;
        const name = text(record(record(entry.update._meta).claudeCode).toolName) ?? "";
        this.#calls.set(toolCallId, { line: this.#lines.length, name });
        this.tools++;
        // With this, too, it hands in what it was asked for.
        this.end = name === "StructuredOutput" ? "completed" : undefined;
      } else if (entry.type === "update" && entry.update.sessionUpdate === "tool_call_update") {
        const { toolCallId } = entry.update;
        const call = this.#calls.get(toolCallId);
        const here = this.#lines.length;
        // Read each line once, even when it contains several results of the same call.
        if (call && call.line < here) {
          if (call.result === undefined) call.result = here;
          else if ((call.more?.at(-1) ?? call.result) !== here) (call.more ??= []).push(here);
        }
        results.push(toolCallId);
      }
    }
    const message = record(said.message);
    if (said.type === "assistant") {
      this.model = text(message.model) === "<synthetic>" ? this.model : (text(message.model) ?? this.model);
      const usage = record(message.usage);
      const used =
        count(usage.input_tokens) +
        count(usage.cache_creation_input_tokens) +
        count(usage.cache_read_input_tokens) +
        count(usage.output_tokens);
      if (used) this.tokens = used;
      if (handsBack || message.stop_reason === "end_turn") this.end = "completed";
    } else if (isInterrupt(said)) this.end = "stopped";
    this.#lines.push({ at, length, events: entries.length, results });
  }

  /** Where the first line at or after this place in the file is. */
  #indexAt(at: number): number {
    return firstIndex(this.#lines, (line) => line.at >= at);
  }

  /** Where the part begins that ends before the line `end`. */
  #startFor(end: number): number {
    let start = end;
    for (let events = 0, bytes = 0; start > 0 && events < MOST_EVENTS && bytes < MOST_BYTES;) {
      const line = this.#lines[--start]!;
      events += line.events;
      bytes += line.length;
    }
    for (let i = end - 1; i >= start; i--)
      for (const id of this.#lines[i]!.results) start = Math.min(start, this.#calls.get(id)?.line ?? start);
    return start;
  }

  /** The part before `before`, such as the `size` it had a moment ago. `earlier`: where to go on, if there is more. */
  async part(before: number): Promise<Read & { earlier: number | undefined }> {
    const end = this.#indexAt(before);
    const start = this.#startFor(end);
    const events = await this.#read(range(start, end));
    return { events, calls: [], earlier: start > 0 ? this.#lines[start]!.at : undefined };
  }

  /**
   * What came from `at` on and before `end`, with what was said before of the calls in it (`calls`: their entries are not new).
   * Undefined when it is more than a part, which is better begun anew.
   */
  async after(at: number, end: number): Promise<Read | undefined> {
    const [from, to] = [this.#indexAt(at), this.#indexAt(end)];
    if (to - from > MOST_EVENTS * 3) return undefined;
    const about: string[] = [];
    const before = new Set<number>();
    let count = 0;
    for (let i = from; i < to; i++) {
      const line = this.#lines[i]!;
      count += line.events;
      if (count > MOST_EVENTS * 3) return undefined;
      for (const id of line.results) {
        const call = this.#calls.get(id);
        if (call && call.line < from) {
          about.push(id);
          before.add(call.line);
        }
      }
    }
    if (!before.size) return { events: await this.#read(range(from, to)), calls: about };
    const ids = new Set(about);
    const prior = (await this.#read([...before].sort((a, b) => a - b))).filter((event) => {
      const id = callId(event);
      return id !== undefined && ids.has(id);
    });
    return { events: [...prior, ...(await this.#read(range(from, to)))], calls: about };
  }

  /** The entries about one call. */
  async call(toolCallId: string): Promise<SessionEvent[]> {
    const begun = this.#calls.get(toolCallId);
    if (!begun) return [];
    const lines = [begun.line];
    if (begun.result !== undefined) lines.push(begun.result);
    if (begun.more) for (const line of begun.more) lines.push(line);
    return (await this.#read(lines)).filter((event) => callId(event) === toolCallId);
  }

  /** The line that begins there, as it is. */
  async line(at: number): Promise<Json | undefined> {
    const found = this.#lines[this.#indexAt(at)];
    if (found?.at !== at) return undefined;
    const file = await open(this.path, "r");
    try {
      const bytes = Buffer.alloc(found.length);
      await file.read(bytes, 0, bytes.length, at);
      return parse(bytes.toString("utf8"));
    } finally {
      await file.close();
    }
  }

  async #read(lines: number[]): Promise<SessionEvent[]> {
    const events: SessionEvent[] = [];
    if (!lines.length) return events;
    const selected = lines.map((i) => this.#lines[i]!);
    const file = await open(this.path, "r");
    try {
      for (let i = 0; i < selected.length;) {
        const { at, length } = selected[i]!;
        let end = at + length;
        let next = i + 1;
        // Read nearby lines together, up to one chunk or a single larger line.
        while (next < selected.length) {
          const line = selected[next]!;
          if (line.at + line.length - at > CHUNK) break;
          end = line.at + line.length;
          next++;
        }
        const bytes = Buffer.alloc(end - at);
        for (let read = 0; read < bytes.length;) {
          const { bytesRead } = await file.read(bytes, read, bytes.length - read, at + read);
          if (!bytesRead) break;
          read += bytesRead;
        }
        for (; i < next; i++) {
          const line = selected[i]!;
          const start = line.at - at;
          const said = parse(bytes.toString("utf8", start, start + line.length));
          if (!said) continue;
          const time = Date.parse(String(said.timestamp)) || 0;
          for (const [k, entry] of entriesOf(said, (id) => this.#calls.get(id)?.name).entries())
            events.push({ seq: line.at * PER_LINE + Math.min(k, PER_LINE - 2) + 1, at: time, ...entry });
        }
      }
    } finally {
      await file.close();
    }
    return events;
  }
}

/** The number before all entries of the line that begins there. */
export const seqBefore = (at: number): number => at * PER_LINE;

const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

const callId = (event: SessionEvent): string | undefined =>
  event.type === "update" ? text((event.update as { toolCallId?: unknown }).toolCallId) : undefined;

function parse(line: string): Json | undefined {
  // Most of the file is noise, such as what was sent to the model.
  if (!line.includes('"user"') && !line.includes('"assistant"') && !line.includes('"queued_command"')) return undefined;
  try {
    const said = record(JSON.parse(line));
    return said.type === "user" || said.type === "assistant" || said.type === "attachment" ? said : undefined;
  } catch {
    return undefined;
  }
}

const blocksOf = (content: unknown): Json[] => (Array.isArray(content) ? content.map(record) : []);

const FORK = "</fork-boilerplate>\nYour directive: ";

const isForkStart = (said: Json) =>
  said.type === "user" &&
  blocksOf(record(said.message).content).some(
    (block) => block.type === "text" && String(block.text).startsWith("<fork-boilerplate>"),
  );

const isInterrupt = (said: Json) =>
  said.type === "user" &&
  blocksOf(record(said.message).content).some((block) => (text(block.text) ?? "").startsWith("[Request interrupted"));

const update = (said: object): SessionEntry => ({ type: "update", update: said }) as SessionEntry;
/** `messageId`: without one the page has two texts that follow each other as one. */
const words = (kind: "agent_message_chunk" | "agent_thought_chunk", said: string, messageId: string) =>
  update({ sessionUpdate: kind, content: { type: "text", text: said }, messageId });

const COMPUTED = "The computed task text follows:\n";

/** What was written to the agent, without what the harness adds. Undefined when nothing of it is left. */
function writtenTo(said: string): string | undefined {
  if (
    /^(<system-reminder|<task-notification|\[Request interrupted|\[Workflow harness — user request|\[Image:)/.test(said)
  )
    return undefined;
  if (said.startsWith("[Workflow harness — computed task]")) {
    const at = said.indexOf(COMPUTED);
    return at < 0
      ? said
      : said
          .slice(at + COMPUTED.length)
          .replace(/^ {2}/gm, "")
          .trim();
  }
  const sent =
    /^The coordinator sent a message while you were working:\n([\s\S]*?)(\n\nAddress this before[^\n]*)?$/.exec(said);
  return (sent ? sent[1]! : said).trim() || undefined;
}

const prompt = (said: string | undefined, images: ContentBlock[] = []): SessionEntry[] =>
  said === undefined && images.length === 0
    ? []
    : [
        {
          type: "prompt",
          content: [...(said === undefined ? [] : [{ type: "text" as const, text: said }]), ...images],
        },
      ];

/** The entries that one line stands for. `nameOf`: the tool of a call before. */
function entriesOf(said: Json, nameOf: (id: string) => string | undefined): SessionEntry[] {
  if (said.type === "attachment") {
    const attachment = record(said.attachment);
    // What is sent to it while it works. What else is queued is the harness's own.
    const isSent = attachment.type === "queued_command" && record(attachment.origin).kind === "coordinator";
    return isSent ? prompt(writtenTo(String(attachment.prompt))) : [];
  }
  const { content } = record(said.message);
  if (said.type === "assistant") {
    return blocksOf(content).flatMap((block, i): SessionEntry[] => {
      const id = `${text(said.uuid) ?? ""}:${i}`;
      if (block.type === "text" && text(block.text)) return [words("agent_message_chunk", block.text as string, id)];
      if (block.type === "thinking" && text(block.thinking))
        return [words("agent_thought_chunk", block.thinking as string, id)];
      if (block.type !== "tool_use" || !text(block.id)) return [];
      const answer = block.name === HANDBACK ? text(record(block.input).message) : undefined;
      if (answer) return [words("agent_message_chunk", answer, id)];
      return [toolCall(block.id as string, String(block.name), record(block.input), text(said.cwd))];
    });
  }
  if (said.isCompactSummary) return [];
  // Sent by whoever started it, also when Claude Code calls it its own.
  const isSent = record(said.origin).kind === "coordinator";
  if (said.isMeta && !isSent) return [];
  if (typeof content === "string") return prompt(writtenTo(content));
  const blocks = blocksOf(content);
  const results = blocks.flatMap((block): SessionEntry[] => {
    if (block.type !== "tool_result" || !text(block.tool_use_id)) return [];
    const id = block.tool_use_id as string;
    if (nameOf(id) === HANDBACK) return [];
    return [toolResult(id, nameOf(id), block, said.toolUseResult)];
  });
  if (results.length > 0) return results;
  const forked = blocks.map((block) => text(block.text) ?? "").find((one) => one.includes(FORK));
  if (forked) return prompt(forked.slice(forked.indexOf(FORK) + FORK.length));
  const written = blocks.flatMap((block) => (block.type === "text" ? (writtenTo(String(block.text)) ?? []) : []));
  return prompt(written.join("\n") || undefined, blocks.flatMap(imageIn));
}

function imageIn(block: Json): ContentBlock[] {
  const { type, data, media_type } = record(block.source);
  return block.type === "image" && type === "base64" && text(data) && text(media_type)
    ? [{ type: "image", data: data as string, mimeType: media_type as string }]
    : [];
}

const textPart = (said: string): ToolCallContent => ({ type: "content", content: { type: "text", text: said } });

/** In a code fence longer than any in it. */
function fenced(said: string): string {
  let fence = "```";
  for (const [, inner] of said.matchAll(/^ {0,3}(`{3,})/gm)) while (inner!.length >= fence.length) fence += "`";
  return `${fence}\n${said}${said.endsWith("\n") ? "" : "\n"}${fence}`;
}

function shown(path: string, cwd: string | undefined): string {
  if (!cwd || !isAbsolute(path)) return path;
  const from = relative(cwd, path);
  return from && from !== ".." && !from.startsWith(`..${sep}`) ? from : path;
}

type Call = {
  title: string;
  kind: ToolKind;
  content?: ToolCallContent[];
  locations?: ToolCallLocation[];
  meta?: Json;
};

function describe(name: string, input: Json, cwd: string | undefined): Call {
  const path = text(input.file_path) ?? text(input.notebook_path) ?? text(input.path);
  const at = path === undefined ? "" : shown(path, cwd);
  const locations = path === undefined ? undefined : [{ path }];
  switch (name) {
    case "Bash":
    case "PowerShell": {
      const about = text(input.description);
      return {
        title: text(input.command) ?? "Terminal",
        kind: "execute",
        ...(about && { content: [textPart(about)] }),
      };
    }
    case "Read": {
      const [offset, limit] = [count(input.offset), count(input.limit)];
      const lines = limit ? ` (${offset || 1} - ${(offset || 1) + limit - 1})` : offset ? ` (from line ${offset})` : "";
      return {
        title: `Read ${at || "File"}${lines}`,
        kind: "read",
        ...(path && { locations: [{ path, line: offset || 1 }] }),
      };
    }
    case "Edit":
    case "MultiEdit":
    case "Write": {
      const edits = name === "MultiEdit" ? blocksOf(input.edits) : [input];
      const content = path
        ? edits.flatMap((edit): ToolCallContent[] => {
            const newText = name === "Write" ? input.content : edit.new_string;
            const oldText = name === "Write" ? null : edit.old_string;
            return typeof newText === "string"
              ? [{ type: "diff", path, oldText: typeof oldText === "string" ? oldText : null, newText }]
              : [];
          })
        : [];
      return {
        title: `${name === "Write" ? "Write" : "Edit"} ${at}`,
        kind: "edit",
        content,
        ...(locations && { locations }),
      };
    }
    case "NotebookEdit":
      return { title: `Edit ${at}`, kind: "edit", ...(locations && { locations }) };
    case "Glob":
      return { title: ["Find", path, text(input.pattern)].filter(Boolean).join(" "), kind: "search" };
    case "Grep":
      return { title: `grep "${text(input.pattern) ?? ""}"${path ? ` ${path}` : ""}`, kind: "search" };
    case "WebFetch": {
      const asked = text(input.prompt);
      return {
        title: `Fetch ${text(input.url) ?? ""}`.trim(),
        kind: "fetch",
        ...(asked && { content: [textPart(asked)] }),
      };
    }
    case "WebSearch":
      return { title: text(input.query) ? `Search "${text(input.query)}"` : "Web search", kind: "fetch" };
    case "Agent":
    case "Task": {
      const asked = text(input.prompt);
      return {
        title: text(input.description) ?? "Task",
        kind: "think",
        ...(asked && { content: [textPart(asked)] }),
      };
    }
    case "Skill":
      return { title: text(input.skill) ? `Load skill: ${text(input.skill)}` : "Load skill", kind: "other" };
    default: {
      const mcp = /^mcp__(.+?)__(.+)$/.exec(name);
      return { title: mcp ? `${mcp[1]}: ${mcp[2]}` : name, kind: "other" };
    }
  }
}

const isCommand = (name: string | undefined) => name === "Bash" || name === "PowerShell";

function toolCall(id: string, name: string, input: Json, cwd: string | undefined): SessionEntry {
  const { title, kind, content, locations } = describe(name, input, cwd);
  return update({
    sessionUpdate: "tool_call",
    toolCallId: id,
    title,
    kind,
    status: "in_progress",
    rawInput: input,
    ...(content && { content }),
    ...(locations && { locations }),
    _meta: { claudeCode: { toolName: name }, ...(isCommand(name) && { terminal_info: { terminal_id: id } }) },
  });
}

/** What Claude Code writes under an agent's answer for the model alone. */
const TRAILER = /(\n*agentId: [^\n]*(\n<usage>[\s\S]*?<\/usage>)?|\n*<usage>[\s\S]*?<\/usage>)\s*$/;

function toolResult(id: string, name: string | undefined, block: Json, structured: unknown): SessionEntry {
  const isError = block.is_error === true;
  const clean = (said: string) => {
    let now = said.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "").replace(/<\/?tool_use_error>/g, "");
    if (name === "Agent" || name === "Task") now = now.replace(TRAILER, "");
    return now.trim() === "" ? "" : now.replace(/\n+$/, "");
  };
  const blocks = typeof block.content === "string" ? [{ type: "text", text: block.content }] : blocksOf(block.content);
  const output = blocks.flatMap((one) => (one.type === "text" ? clean(String(one.text)) || [] : [])).join("\n");
  const images = blocks.flatMap(imageIn).flatMap((image) => (image.type === "image" ? [stepPicture(image)] : []));
  const status = isError ? "failed" : "completed";
  const said = { sessionUpdate: "tool_call_update", toolCallId: id, status };
  if (isCommand(name)) {
    const { stdout, stderr } = record(structured);
    const printed =
      typeof stdout === "string" ? [stdout, stderr].filter((one) => text(one)).join("\n") || output : output;
    const code = /^Exit code (\d+)/.exec(printed)?.[1];
    return update({
      ...said,
      ...(images.length > 0 && { content: images }),
      _meta: {
        terminal_output: { data: printed },
        ...((code !== undefined || !isError) && { terminal_exit: { exit_code: Number(code ?? 0) } }),
      },
    });
  }
  // A diff that went through stays as the call has it.
  if (!isError && (name === "Edit" || name === "MultiEdit" || name === "Write")) return update(said);
  const references = blocks.flatMap((one) =>
    one.type === "tool_reference" ? [`Tool: ${text(one.tool_name) ?? ""}`] : [],
  );
  const all = [output, ...references].filter(Boolean).join("\n");
  const content = [...(all ? [textPart(name === "Read" || isError ? fenced(all) : all)] : []), ...images];
  return update({ ...said, ...(content.length > 0 && { content }) });
}
