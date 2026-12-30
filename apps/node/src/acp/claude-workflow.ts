import type { Workflow, WorkflowAgent } from "@veynode/protocol";
import { beginning } from "@veynode/protocol/printed";

import { endOf } from "./background-tasks";

/**
 * How a workflow of Claude Code goes: a script that starts many agents beside the conversation, phase after phase.
 * Neither ACP nor the types of its SDK have the phases and the agents (`workflow_progress`), so nothing here counts on
 * them: without them there is only how long it takes and what it uses.
 */
export const WORKFLOW_WANTED = ["task_started", "task_progress", "task_notification"].map((subtype) => ({
  type: "system",
  subtype,
}));

/** The part of Claude Code's messages on a task that is used here (`SDKTaskProgressMessage` and `…Notification…`). */
export type ClaudeTaskNews = {
  subtype?: string;
  task_id: string;
  tool_use_id?: string;
  /** Of a workflow that runs: what it is for. */
  summary?: string;
  /** Only once it is over. */
  status?: string;
  usage?: { total_tokens: number; duration_ms: number; tool_uses?: number };
  workflow_progress?: unknown;
  /** Of an agent of a workflow that has called another tool, in place of all there is of it. */
  workflow_agent_tool_calls?: { index: number; toolCalls: number }[];
  /** Of an agent: its kind and what it is asked, and then what it does. */
  subagent_type?: string;
  prompt?: string;
  description?: string;
  last_tool_name?: string;
};

type Entry = Record<string, unknown>;
const LONGEST = 160;

/** The same workflow after this message. Undefined when it is about something else, such as a command. */
export function workflowAfter(before: Workflow | undefined, news: ClaudeTaskNews, now: number): Workflow | undefined {
  const { tool_use_id: toolCallId = before?.toolCallId, summary, status, usage } = news;
  // A task that is taken up again belongs to another call.
  const known = before?.toolCallId === toolCallId ? before : undefined;
  if (!toolCallId || (!known && (status || !news.workflow_progress))) return undefined;
  const entries = (Array.isArray(news.workflow_progress) ? news.workflow_progress : []) as Entry[];
  return {
    toolCallId,
    title: known?.title ?? cut(summary) ?? "Workflow",
    status: status === undefined ? "running" : endOf(status),
    startedAt: known?.startedAt ?? now - (usage?.duration_ms ?? 0),
    ...(status !== undefined && { endedAt: now }),
    tokens: usage?.total_tokens ?? known?.tokens ?? 0,
    // Each message has all of them, or only those that are new.
    phases: merged(known?.phases, entries, "workflow_phase", (id, { title }) => ({ id, title: cut(title) ?? `${id}` })),
    agents: called(merged(known?.agents, entries, "workflow_agent", agentIn), news.workflow_agent_tool_calls),
  };
}

const called = (agents: WorkflowAgent[], calls: ClaudeTaskNews["workflow_agent_tool_calls"]): WorkflowAgent[] =>
  calls
    ? agents.map((agent) => {
        const tools = calls.find(({ index }) => index === agent.id)?.toolCalls;
        return tools === undefined ? agent : { ...agent, tools };
      })
    : agents;

function merged<T extends { id: number }>(
  known: T[] = [],
  entries: Entry[],
  type: string,
  read: (id: number, entry: Entry) => T,
): T[] {
  const all = new Map(known.map((one) => [one.id, one]));
  for (const entry of entries)
    if (entry?.type === type && typeof entry.index === "number") all.set(entry.index, read(entry.index, entry));
  return [...all.values()].toSorted((a, b) => a.id - b.id);
}

/** What it says of an agent that still ran when the person stopped the workflow, which it calls an error too. */
const WAS_STOPPED = /^Stopped because the workflow/;

function agentIn(id: number, entry: Entry): WorkflowAgent {
  const wasStopped = entry.state === "error" && WAS_STOPPED.test(String(entry.error));
  const state =
    entry.state === "done"
      ? "done"
      : entry.state === "error" && !wasStopped
        ? "failed"
        : typeof entry.startedAt === "number" && !wasStopped
          ? "running"
          : "waiting";
  const { phaseIndex: phase, durationMs: took, lastToolName: tool, lastToolSummary, tokens, toolCalls: tools } = entry;
  const about = cut(lastToolSummary);
  // A command says what it does by itself.
  const does = tool === "Bash" && about ? about : cut([tool, about].filter(Boolean).join(" "));
  const says = state === "failed" ? cut(entry.error) : state === "running" ? does : undefined;
  return {
    id,
    label: cut(entry.label) ?? `Agent ${id}`,
    state,
    ...(typeof phase === "number" && { phase }),
    ...(typeof took === "number" && { took }),
    ...(typeof tokens === "number" && { tokens }),
    ...(typeof tools === "number" && { tools }),
    ...(says && { says }),
  };
}

/** Its beginning, in one line. Undefined when there is nothing. */
function cut(text: unknown): string | undefined {
  if (typeof text !== "string") return undefined;
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > LONGEST ? `${beginning(line, LONGEST)}…` : line || undefined;
}
