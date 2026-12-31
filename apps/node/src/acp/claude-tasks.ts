import type { AnyMessage } from "@agentclientprotocol/sdk";
import type { BackgroundTask } from "@veynode/protocol";

import { WORKFLOW_WANTED } from "./claude-workflow";

/**
 * What Claude Code does beside the conversation: commands and agents that go on after the turn. None of this is in
 * ACP. The list comes as Claude Code's own message, whole after every change. Only with the capability can a task be
 * stopped; the adapter then also tells of each task in updates that the SDK takes for broken ones.
 */
export const TASKS = "asyncTasks";
export const TASKS_WANTED = {
  claudeCode: { emitRawSDKMessages: [{ type: "system", subtype: "background_tasks_changed" }, ...WORKFLOW_WANTED] },
};
/** For an agent of its own, which the adapter does not stop. */
export const stopItself = ({ id, title }: BackgroundTask): string =>
  `The person has stopped your background agent "${title}". Stop it now with TaskStop (task_id "${id}") and do not start it again. Then go on with what you were at, or end your turn if there is nothing.`;
export const STOP_TASK = "_session/async_task/stop";

/** The part of Claude Code's message that is used here (`SDKBackgroundTasksChangedMessage` in its SDK). */
export type ClaudeTask = {
  task_id: string;
  task_type: string;
  description: string;
  start_time?: number;
  ambient?: boolean;
};

export const tasksOf = (tasks: ClaudeTask[]): BackgroundTask[] =>
  tasks
    // Those are no work, such as what waits for a file to change.
    .filter(({ ambient }) => !ambient)
    .map(({ task_id: id, task_type: type, description: title, start_time: startedAt }) => {
      const kind = type === "local_bash" ? "command" : type.includes("agent") ? "agent" : "other";
      // The adapter does not stop monitors, nor agents: those Claude Code is asked to stop itself.
      return { id, title, kind, canStop: !type.includes("monitor"), startedAt };
    });

type TaskUpdate = {
  sessionUpdate?: unknown;
  asyncTaskId?: string;
  taskType?: string;
  state?: string;
  name?: string;
  canStop?: boolean;
};

/** What only these updates tell of: a turn that Claude Code begins by itself or Codex for its goal, and a command that Codex leaves running. */
export const UNLISTED = new Set(["turn", "shell"]);
export const ENDED = new Set(["completed", "failed", "stopped"]);

type Unlisted = {
  /** How many turns it works on now without having been asked. */
  onTurns: (turns: number) => void;
  /** All commands of Codex that run now. `ended`: the one that is over since the last time, and how that went. */
  onShells: (shells: BackgroundTask[], ended?: { id: string; status: string }) => void;
  /**
   * The agent says its whole list by itself. Claude Code does, and its adapter calls its commands shells too: taken for
   * those of Codex, they would be all that runs, and its agents and workflows would be over.
   */
  listsItsTasks?: boolean;
};

/** Leaves out the adapter's updates on tasks. */
export function withoutTaskUpdates({ onTurns, onShells, listsItsTasks }: Unlisted) {
  const turns = new Set<string>();
  const shells = new Map<string, BackgroundTask>();
  return new TransformStream<AnyMessage, AnyMessage>({
    transform(message, controller) {
      const { update } = ("params" in message ? (message.params ?? {}) : {}) as { update?: TaskUpdate };
      if (!String(update?.sessionUpdate).startsWith("async_task_")) return controller.enqueue(message);
      const { asyncTaskId: id = "", taskType, state = "", name, canStop = false } = update ?? {};
      if (taskType === "turn") onTurns(turns.add(id).size);
      else if (taskType === "shell") {
        if (listsItsTasks) return;
        shells.set(id, { id, title: name || "Command", kind: "command", canStop });
        onShells([...shells.values()]);
      } else if (!ENDED.has(state)) return;
      else if (turns.delete(id)) onTurns(turns.size);
      else if (shells.delete(id)) onShells([...shells.values()], { id, status: state });
    },
  });
}
