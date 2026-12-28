import type { AnyMessage } from "@agentclientprotocol/sdk";
import { expect, test } from "bun:test";

import { withSubagents } from "./codex-subagents";

const says = (sessionId: string, update: object) => ({
  jsonrpc: "2.0",
  method: "session/update",
  params: { sessionId, update },
});
const spawned = (sessionId: string, subagentSessionId: string, task: string) =>
  says(sessionId, { sessionUpdate: "subagent_spawned", subagentSessionId, name: subagentSessionId, task });
const text = { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "hi" } };

async function heard(...messages: object[]) {
  const from = new ReadableStream<AnyMessage>({
    start(controller) {
      for (const message of messages) controller.enqueue(message as AnyMessage);
      controller.close();
    },
  });
  return (await Array.fromAsync(from.pipeThrough(withSubagents()))) as { method: string; params: any }[];
}

test("a subagent is a call of the chat, and what it does and asks is under it, however deep", async () => {
  const all = await heard(
    spawned("chat", "one", "Look at the tests"),
    spawned("one", "two", "Delegated task for two"),
    says("two", { ...text, _meta: { codex: { phase: "final" } } }),
    { jsonrpc: "2.0", id: 1, method: "session/request_permission", params: { sessionId: "one", toolCall: {} } },
    says("chat", { sessionUpdate: "subagent_state_update", subagentSessionId: "one", state: "completed" }),
    says("one", { sessionUpdate: "subagent_state_update", subagentSessionId: "two", state: "cancelled" }),
  );
  expect(all.map(({ params }) => params.sessionId)).toEqual(Array(6).fill("chat"));
  const [one, two, said, asked, done, cut] = all.map(({ params }) => params.update ?? params.toolCall);
  expect(one).toMatchObject({ sessionUpdate: "tool_call", toolCallId: "one", status: "in_progress" });
  expect(one.content[0].content.text).toBe("Look at the tests");
  expect(one._meta.claudeCode).toBeUndefined();
  expect(two).toMatchObject({ toolCallId: "two", content: [], _meta: { claudeCode: { parentToolUseId: "one" } } });
  expect(said._meta).toEqual({ codex: { phase: "final" }, claudeCode: { parentToolUseId: "two" } });
  expect(asked._meta).toEqual({ claudeCode: { parentToolUseId: "one" } });
  expect(done).toEqual({ sessionUpdate: "tool_call_update", toolCallId: "one", status: "completed" });
  expect(cut).toMatchObject({ toolCallId: "two", status: "failed", _meta: { veynode: { stopped: true } } });
});

test("what a subagent says of its own session does not change the chat's", async () => {
  const usage = { sessionUpdate: "usage_update", used: 1, size: 2 };
  const config = { sessionUpdate: "config_option_update", configOptions: [] };
  const all = await heard(spawned("chat", "one", ""), says("one", usage), says("one", config), says("chat", usage));
  expect(all.slice(1)).toEqual([says("chat", usage)] as never);
});

test("the call with which an older model begins a subagent does not run on", async () => {
  const spawn = { sessionUpdate: "tool_call", toolCallId: "t", title: "spawnAgent", status: "in_progress" };
  expect(await heard(says("chat", spawn))).toEqual([says("chat", { ...spawn, status: "completed" })] as never);
});
