import type { AnyMessage, SessionUpdate } from "@agentclientprotocol/sdk";

/**
 * With this word Codex's adapter gives each subagent a session of its own, in updates that the SDK takes for broken
 * ones. Claude's adapter knows it too, but says without it already which call a subagent works for.
 */
export const SUBAGENTS = "nativeSubagentSessions";

type Told = {
  sessionUpdate?: string;
  subagentSessionId?: string;
  name?: string;
  task?: string;
  state?: string;
  title?: string;
  status?: string;
  _meta?: Record<string, unknown> | null;
};
type Params = { sessionId?: string; update?: Told; toolCall?: { _meta?: Record<string, unknown> | null } };

/** What a subagent says that has a place under its call. The rest would be taken for the chat's own, such as its usage. */
const SHOWN = new Set<unknown>(["agent_message_chunk", "agent_thought_chunk", "tool_call", "tool_call_update"]);
/** What the adapter says when it was not told the task. */
const NO_TASK = /^Delegated task\b/;

const paramsOf = (message: AnyMessage) => ("params" in message ? (message.params ?? {}) : {}) as Params;

/** Which subagent begins or ends with this message. */
export function subagentNews(message: AnyMessage): { id: string; runs: boolean } | undefined {
  const { sessionUpdate, subagentSessionId: id } = paramsOf(message).update ?? {};
  if (id === undefined) return undefined;
  if (sessionUpdate === "subagent_spawned") return { id, runs: true };
  return sessionUpdate === "subagent_state_update" ? { id, runs: false } : undefined;
}

/** The call that stands for a subagent. It goes on beside what the agent does, which need not wait for it. */
export const isSubagentCall = ({ _meta }: SessionUpdate): boolean =>
  (_meta?.codex as { subagent?: unknown } | undefined)?.subagent === true;

/** Makes a call of each subagent of Codex, with what it does under it, as Claude's adapter has it. */
export function withSubagents() {
  /** The session of the chat, by that of each subagent, however deep. */
  const roots = new Map<string, string>();
  const under = (parent: string, meta?: Record<string, unknown> | null) => ({
    ...meta,
    claudeCode: { parentToolUseId: parent },
  });
  const shown = (message: AnyMessage): AnyMessage | undefined => {
    const params = paramsOf(message);
    const { sessionId = "", update, toolCall } = params;
    const root = roots.get(sessionId);
    const say = (changed: object) =>
      ({ ...message, params: { ...params, sessionId: root ?? sessionId, ...changed } }) as AnyMessage;
    const news = subagentNews(message);
    if (news) {
      const toolCallId = news.id;
      if (!news.runs) {
        const status = update!.state === "completed" ? "completed" : "failed";
        // ACP has no word for one that was stopped.
        const _meta = update!.state === "cancelled" ? { veynode: { stopped: true } } : undefined;
        return say({ update: { sessionUpdate: "tool_call_update", toolCallId, status, ...(_meta && { _meta }) } });
      }
      roots.set(toolCallId, root ?? sessionId);
      const { name, task = "" } = update!;
      const content = NO_TASK.test(task) ? [] : [{ type: "content", content: { type: "text", text: task } }];
      const _meta = { codex: { subagent: true }, ...(root !== undefined && under(sessionId)) };
      const call = { toolCallId, title: name || "Subagent", kind: "think", status: "in_progress", content, _meta };
      return say({ update: { sessionUpdate: "tool_call", ...call } });
    }
    // With its older models no session follows, and the adapter keeps to itself that this has ended. It takes a moment.
    const isOldSpawn = update?.sessionUpdate === "tool_call" && update.title === "spawnAgent";
    if (isOldSpawn && root === undefined) return say({ update: { ...update, status: "completed" } });
    if (root === undefined) return message;
    if (toolCall) return say({ toolCall: { ...toolCall, _meta: under(sessionId, toolCall._meta) } });
    // A question.
    if (!update) return say({});
    if (SHOWN.has(update.sessionUpdate)) return say({ update: { ...update, _meta: under(sessionId, update._meta) } });
    // What it leaves running: see claude-tasks.ts.
    return update.sessionUpdate?.startsWith("async_task_") ? say({}) : undefined;
  };
  return new TransformStream<AnyMessage, AnyMessage>({
    transform(message, controller) {
      const now = shown(message);
      if (now) controller.enqueue(now);
    },
  });
}
