import { afterEach, beforeEach, expect, jest, test } from "bun:test";

import { type ClaudeStream, ClaudeWriting } from "./claude-writing";

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

test("what is written for a wanted tool is told as it grows, not at each word, and whole at its end", () => {
  const told: unknown[] = [];
  const writing = new ClaudeWriting(
    (tool) => tool === "mcp__s__draw",
    (id, _, input) => told.push([id, input]),
  );
  const hear = (event: ClaudeStream["event"], parent: string | null = null) =>
    writing.hear({ type: "stream_event", parent_tool_use_id: parent, event });
  const start = (index: number, id: string, name: string) =>
    ({ type: "content_block_start", index, content_block: { type: "tool_use", id, name } }) as const;
  const add = (index: number, partial_json: string) =>
    hear({ type: "content_block_delta", index, delta: { type: "input_json_delta", partial_json } });

  hear({ type: "message_start" });
  hear(start(0, "other", "mcp__s__read"));
  hear(start(1, "beside", "mcp__s__draw"), "its-own-agent");
  hear(start(1, "a", "mcp__s__draw"));
  add(0, '{"x": "no');
  for (const piece of ['{"shape', 's": ["ci', "rc", 'le", "squ']) add(1, piece);
  expect(told).toEqual([["a", {}]]);
  jest.advanceTimersByTime(300);
  expect(told.splice(0)).toEqual([
    ["a", {}],
    ["a", { shapes: ["circle", "squ"] }],
  ]);
  add(1, 'are"]}');
  hear({ type: "content_block_stop", index: 1 });
  expect(told.splice(0)).toEqual([["a", { shapes: ["circle", "square"] }]]);
  jest.runAllTimers();
  expect(told).toEqual([]);
});
