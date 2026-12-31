import { lstat } from "node:fs/promises";

import type { SessionEvent, TaskDetail } from "@veynode/protocol";
import { beginning } from "@veynode/protocol/printed";

import type { ClaudeTaskNews } from "./claude-workflow";

/** What Claude Code says of its tasks beside how they go: kept for who looks at one, and not told all the time. */
type Heard = Pick<TaskDetail, "type" | "model" | "asked" | "answer" | "now"> & {
  /** The call that started it. */
  call?: string;
  used?: { tokens: number; tools: number };
  /** Of an agent of a workflow: the id that Claude Code gave it, by which its transcript is named. */
  agentId?: string;
};
export type KeptDetails = [key: string, heard: Heard][];

/** Of a long prompt or answer, and of so many tasks and agents. */
const LONGEST = 20_000;
const MOST = 1000;

type Entry = Record<string, unknown>;

export class TaskDetails {
  /** By the id of a task, and of an agent of a workflow by the call that started that and its number. */
  #heard = new Map<string, Heard>();

  get kept(): KeptDetails {
    return [...this.#heard];
  }

  set kept(left: KeptDetails) {
    this.#heard = new Map(left);
  }

  get(id: string, agent?: number): Heard | undefined {
    return this.#heard.get(agent === undefined ? id : keyOf(id, agent));
  }

  /** The task that a call has started. */
  taskOf(call: string): string | undefined {
    // A workflow's agents have no call of their own.
    return [...this.#heard].findLast(([, heard]) => heard.call === call)?.[0];
  }

  /** Whether what an agent has used is another now. */
  hear(news: ClaudeTaskNews): boolean {
    const { subtype, task_id: id, tool_use_id: call, usage } = news;
    if (Array.isArray(news.workflow_progress) && call)
      for (const entry of news.workflow_progress as Entry[])
        if (entry?.type === "workflow_agent" && typeof entry.index === "number")
          this.#add(keyOf(call, entry.index), {
            agentId: text(entry.agentId),
            model: text(entry.model),
            asked: text(entry.promptPreview),
            answer: text(entry.resultPreview) ?? text(entry.error),
            now: text([entry.lastToolName, entry.lastToolSummary].filter(Boolean).join(" ")),
          });
    const used = usage?.tool_uses === undefined ? undefined : { tokens: usage.total_tokens, tools: usage.tool_uses };
    const before = this.#heard.get(id)?.used;
    this.#add(id, {
      call,
      used,
      type: text(news.subagent_type),
      asked: subtype === "task_started" ? text(news.prompt) : undefined,
      answer: subtype === "task_notification" ? text(news.summary) : undefined,
      now: subtype === "task_progress" ? text(news.last_tool_name && news.description) : undefined,
    });
    return used !== undefined && (used.tokens !== before?.tokens || used.tools !== before?.tools);
  }

  /** What is not said this time stays as it was. */
  #add(key: string, said: { [K in keyof Heard]: Heard[K] | undefined }): void {
    const heard = { ...this.#heard.get(key) };
    for (const [name, value] of Object.entries(said)) if (value !== undefined) Object.assign(heard, { [name]: value });
    this.#heard.set(key, heard);
    if (this.#heard.size > MOST) this.#heard.delete(this.#heard.keys().next().value!);
  }
}

const keyOf = (call: string, agent: number) => `${call} ${agent}`;

const text = (said: unknown): string | undefined => {
  if (typeof said !== "string" || !said.trim()) return undefined;
  return said.length > LONGEST ? `${beginning(said, LONGEST)}…` : said;
};

/** What a command is, and where Claude Code writes what it prints, from all the log has of the call that started it. */
export function commandOf(about: SessionEvent[], taskId: string): { command?: string; path?: string } {
  let command: string | undefined;
  let path: string | undefined;
  // Claude Code says it in its answer to the call. Only a file of this very task is taken from there.
  const says = new RegExp(`Output is being written to: (.+?[\\\\/]tasks[\\\\/]${RegExp.escape(taskId)}\\.output)`);
  const search = (value: unknown): void => {
    if (typeof value === "string") path ??= says.exec(value)?.[1];
    else if (value && typeof value === "object") Object.values(value).forEach(search);
  };
  for (const event of about) {
    if (event.type !== "update") continue;
    const { rawInput } = event.update as { rawInput?: { command?: unknown } };
    if (typeof rawInput?.command === "string") command = rawInput.command;
    search(event.update);
  }
  return { ...(command && { command }), ...(path && { path }) };
}

/** As much of the end of an output as is read, and shown. */
const TAIL_BYTES = 16_384;
const TAIL_LINES = 40;

/** The last lines of what a command has printed. Undefined when there is no file, or nothing in it. */
export async function tailOf(path: string, clean: (said: string) => string): Promise<string | undefined> {
  // A link could lead anywhere.
  if (!(await lstat(path).catch(() => undefined))?.isFile()) return undefined;
  const file = Bun.file(path);
  const size = file.size;
  const read = await file
    .slice(Math.max(0, size - TAIL_BYTES))
    .text()
    .catch(() => "");
  // What was read may begin in the middle of a line, and then in the middle of a secret.
  const whole = size > TAIL_BYTES ? read.slice(read.indexOf("\n") + 1) : read;
  const lines = clean(Bun.stripANSI(whole))
    .replace(/\r?\n$/, "")
    .split(/\r?\n/)
    // What is written over itself, such as a progress bar, shows its last state.
    .map((line) => line.slice(line.lastIndexOf("\r") + 1));
  return lines.slice(-TAIL_LINES).join("\n") || undefined;
}
