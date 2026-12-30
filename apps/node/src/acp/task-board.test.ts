import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import type { BackgroundTask, Workflow } from "@veynode/protocol";

import { TaskBoard } from "./task-board";

/** What the log and the pages get, one after the other. */
let heard: string[];
let board: TaskBoard;
/** Whether the last workflow was cut, each time none runs any more. */
let overs: boolean[];

beforeEach(() => {
  jest.useFakeTimers();
  heard = [];
  overs = [];
  board = new TaskBoard({
    log: (entry) => {
      const { veynode } = (entry.type === "update" && entry.update._meta) as { veynode: { workflow: Workflow } };
      heard.push(`log ${veynode.workflow.status}`);
    },
    tell: ({ tasks, endedTasks = [] }) => {
      const running = tasks.map(({ workflow }) => workflow?.tokens ?? "no workflow");
      heard.push(`told ${[...running, ...endedTasks.map(({ how }) => how)].join(", ")}`);
    },
    clean: (said) => said,
    onOver: (isCut) => void overs.push(isCut),
  });
});
afterEach(() => jest.useRealTimers());

const task: BackgroundTask = { id: "w", title: "Review", kind: "other", canStop: true };
const goes = (tokens: number, status?: string) =>
  board.hear({
    ...{ task_id: "w", tool_use_id: "call", summary: "Review", workflow_progress: [], ...(status && { status }) },
    usage: { total_tokens: tokens, duration_ms: 0 },
  });

test("the log has only how a workflow begins and ends, and pages are told what is between now and then", () => {
  board.set([task]);
  goes(1);
  expect(heard).toEqual(["told no workflow", "told 1", "log running"]);
  heard = [];
  goes(2);
  goes(3);
  jest.advanceTimersByTime(999);
  expect(heard).toEqual([]);
  jest.advanceTimersByTime(1);
  expect(heard).toEqual(["told 3"]);
  goes(4, "completed");
  board.set([]);
  expect(heard).toEqual(["told 3", "log completed", "told completed"]);
});

test("what was to be told in a moment is not told again after something newer", () => {
  board.set([task]);
  goes(1);
  goes(2);
  heard = [];
  board.set([task, { ...task, id: "other" }]);
  jest.advanceTimersByTime(1000);
  expect(heard).toEqual(["told 2, no workflow"]);
});

test("a workflow that is gone without a word was stopped, also when the chat ends", () => {
  board.set([task]);
  goes(1);
  heard = [];
  board.set([]);
  expect(heard).toEqual(["log stopped", "told stopped"]);
  expect(board.set([])).toBe(false);

  board.set([task]);
  board.hear({ task_id: "w", tool_use_id: "again", workflow_progress: [] });
  heard = [];
  board.close();
  board.close();
  expect(heard).toEqual(["log stopped"]);
});

test("it is told when no workflow runs any more, and whether the last was cut, but not when the chat ends", () => {
  const other = { ...task, id: "other" };
  board.set([task, other]);
  goes(1);
  board.hear({ task_id: "other", tool_use_id: "call 2", summary: "Other", workflow_progress: [] });
  goes(2, "stopped");
  expect(overs).toEqual([]);
  board.hear({ task_id: "other", status: "completed" });
  expect(overs).toEqual([false]);
  board.hear({ task_id: "third", tool_use_id: "call 3", summary: "Third", workflow_progress: [] });
  board.set([]);
  expect(overs).toEqual([false, true]);
  board.hear({ task_id: "fourth", tool_use_id: "call 4", summary: "Fourth", workflow_progress: [] });
  board.close();
  expect(overs).toEqual([false, true]);
});

test("a server has a row of its own, unless the command that runs it has one", () => {
  const rows: string[][] = [];
  board = new TaskBoard({
    ...{ log: () => {}, clean: (said) => said, onOver: () => {} },
    tell: ({ tasks }) => rows.push(tasks.map(({ id, port }) => `${id} ${port ?? "-"}`)),
  });
  board.set([task]);
  const server = { pid: 7, conversation: "c", command: "vite" };
  board.servers = [
    { ...server, port: 5173, taskId: "w" },
    { ...server, pid: 8, port: 3000, taskId: "gone" },
  ];
  board.set([]);
  expect(rows.slice(1)).toEqual([
    ["w 5173", "port:8:3000 3000"],
    ["port:7:5173 5173", "port:8:3000 3000"],
  ]);
  expect(board.server("port:8:3000")?.pid).toBe(8);
});
