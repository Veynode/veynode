import type { AnyMessage } from "@agentclientprotocol/sdk";
import { expect, test } from "bun:test";

import { withoutTaskUpdates } from "./claude-tasks";

test("the adapter's updates on tasks go no further, and say what else the agent still does", async () => {
  const heard: unknown[] = [];
  const update = (update: object) => ({ jsonrpc: "2.0", method: "session/update", params: { update } }) as AnyMessage;
  const said = update({ sessionUpdate: "agent_message_chunk" });
  const messages = [
    update({ sessionUpdate: "async_task_spawned", asyncTaskId: "own", taskType: "turn" }),
    said,
    // In Claude Code's own list.
    update({ sessionUpdate: "async_task_spawned", asyncTaskId: "listed", taskType: "local_bash" }),
    update({ sessionUpdate: "async_task_state_update", asyncTaskId: "listed", state: "completed" }),
    update({
      sessionUpdate: "async_task_spawned",
      asyncTaskId: "codex",
      taskType: "shell",
      name: "bun dev",
      canStop: true,
    }),
    update({ sessionUpdate: "async_task_progress", asyncTaskId: "codex" }),
    update({ sessionUpdate: "async_task_state_update", asyncTaskId: "own", state: "completed" }),
    update({ sessionUpdate: "async_task_state_update", asyncTaskId: "codex", state: "running" }),
    update({ sessionUpdate: "async_task_state_update", asyncTaskId: "codex", state: "stopped" }),
  ];
  const from = new ReadableStream<AnyMessage>({
    start(controller) {
      for (const message of messages) controller.enqueue(message);
      controller.close();
    },
  });
  const through = from.pipeThrough(
    withoutTaskUpdates({ onTurns: (turns) => heard.push(turns), onShells: (...told) => heard.push(told) }),
  );
  expect(await Array.fromAsync(through)).toEqual([said]);
  expect(heard).toEqual([
    1,
    [[{ id: "codex", title: "bun dev", kind: "command", canStop: true }]],
    0,
    [[], { id: "codex", status: "stopped" }],
  ]);
});

test("the shells of an agent that says its own list do not take the place of that", async () => {
  const heard: unknown[] = [];
  const update = { sessionUpdate: "async_task_spawned", asyncTaskId: "one", taskType: "shell" };
  const message = { jsonrpc: "2.0", method: "session/update", params: { update } } as AnyMessage;
  const sent = new ReadableStream<AnyMessage>({ start: (to) => (to.enqueue(message), to.close()) });
  const through = sent.pipeThrough(
    withoutTaskUpdates({ onTurns: () => {}, onShells: (shells) => heard.push(shells), listsItsTasks: true }),
  );
  expect(await Array.fromAsync(through)).toEqual([]);
  expect(heard).toEqual([]);
});
