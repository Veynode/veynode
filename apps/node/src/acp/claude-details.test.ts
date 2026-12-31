import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { SessionEvent } from "@veynode/protocol";

import { commandOf, TaskDetails, tailOf } from "./claude-details";

test("a task is what all its messages say, and an agent of a workflow what the last one says", () => {
  const details = new TaskDetails();
  const news = { task_id: "a", tool_use_id: "call" };
  details.hear({ ...news, subtype: "task_started", subagent_type: "Explore", prompt: "Look around" });
  const usage = { total_tokens: 900, tool_uses: 2, duration_ms: 5 };
  const goesOn = { ...news, subtype: "task_progress", usage, last_tool_name: "Read", description: "Reading a.ts" };
  expect(details.hear(goesOn)).toBe(true);
  expect(details.hear(goesOn)).toBe(false);
  details.hear({ ...news, subtype: "task_notification", summary: "Nothing there" });
  expect(details.get("a")).toEqual({
    call: "call",
    type: "Explore",
    asked: "Look around",
    now: "Reading a.ts",
    answer: "Nothing there",
    used: { tokens: 900, tools: 2 },
  });
  details.hear({
    task_id: "w",
    tool_use_id: "script",
    workflow_progress: [{ type: "workflow_agent", index: 1, model: "haiku", promptPreview: "Count" }],
  });
  expect(details.get("script", 1)).toEqual({ model: "haiku", asked: "Count" });
});

const call = (more: object) =>
  ({ type: "update", update: { sessionUpdate: "tool_call_update", toolCallId: "call", ...more } }) as SessionEvent;

test("only the output file of the task itself is taken from what the call says", () => {
  const says = (path: string) =>
    call({ content: [{ content: { text: `Output is being written to: ${path}. More.` } }] });
  expect(commandOf([call({ rawInput: { command: "bun run check" } }), says("/tmp/s/tasks/b1.output")], "b1")).toEqual({
    command: "bun run check",
    path: "/tmp/s/tasks/b1.output",
  });
  expect(commandOf([says("/etc/passwd")], "b1")).toEqual({});
});

test("the end of an output is its last lines, each as it last was, and a link is not followed", async () => {
  const folder = mkdtempSync(join(tmpdir(), "tail-"));
  try {
    mkdirSync(join(folder, "tasks"));
    const path = join(folder, "tasks", "b1.output");
    const lines = Array.from({ length: 2000 }, (_, i) => `line ${i} key`);
    writeFileSync(path, `${lines.join("\n")}\n10%\r\u001b[32m90%\u001b[0m\n`);
    const tail = await tailOf(path, (said) => said.replaceAll("key", "***"));
    expect(tail?.split("\n")).toHaveLength(40);
    expect(tail?.endsWith("line 1999 ***\n90%")).toBe(true);
    symlinkSync(path, join(folder, "link"));
    expect(await tailOf(join(folder, "link"), (said) => said)).toBeUndefined();
  } finally {
    rmSync(folder, { recursive: true });
  }
});
