import { expect, test } from "bun:test";

import { glmBridge, limitIn, poolsOf } from "./glm-usage";
import { limitsOf } from "./quota";

const now = Date.parse("2026-12-27T10:00:00Z");
const [soon, later] = ["2026-12-27T12:00:00.000Z", "2026-12-30T00:00:00.000Z"];
const short = { id: "tokens_limit-3-5", label: "5-hour Model quota", usedPercent: 100, resetsAt: soon };
const weekly = { id: "tokens_limit-6-1", label: "1-week Model quota", usedPercent: 40, resetsAt: later };
const tools = { id: "time_limit-5-1", label: "MCP quota", usedPercent: 100, unit: "calls", resetsAt: later };
const usage = (...windows: (typeof short & { unit?: string })[]) => ({
  checkedAt: new Date(now).toISOString(),
  windows,
});

test("each window of the plan is a limit", () => {
  expect(limitsOf(poolsOf(usage(short, weekly)))).toEqual([
    { name: "5-hour Model quota", percent: 100, resetsAt: Date.parse(soon), reached: true },
    { name: "1-week Model quota", percent: 40, resetsAt: Date.parse(later) },
  ]);
});

test("the model answers again once the last limit that is reached is over", () => {
  expect(limitIn(usage(short, weekly), now)).toEqual({ resetsAt: soon });
  expect(limitIn(usage(short, { ...weekly, usedPercent: 100 }), now)).toEqual({ resetsAt: later });
});

test("tools that are used up and limits that are over by now keep no model from answering", () => {
  expect(limitIn(usage(tools, weekly), now)).toBeUndefined();
  expect(limitIn(usage(short), Date.parse(soon) + 1)).toBeUndefined();
});

test("only an agent that says it can be asked for its usage is asked", () => {
  expect(glmBridge.fits!({ _meta: { "glm-acp-agent/usage": { version: 1, method: "_glm/usage" } } })).toBe(true);
  expect(glmBridge.fits!({ loadSession: true })).toBe(false);
});
