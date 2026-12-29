import { expect, test } from "bun:test";
import type { SessionState } from "@veynode/protocol";

import {
  choose,
  configOf,
  configOfNew,
  configOfOpened,
  isBypassed,
  isBypassedByUs,
  modeBehind,
  sameAs,
  stateChange,
  toldState,
  withBypass,
  withModels,
  withoutRepeats,
} from "./session-state";

const modes = {
  currentModeId: "ask",
  availableModes: [
    { id: "ask", name: "Ask" },
    { id: "code", name: "Code" },
  ],
};

test("an agent with modes only gets them as a setting, and a mode update changes it", () => {
  const config = configOf({ modes });
  expect(config).toMatchObject([{ id: "mode", type: "select", currentValue: "ask" }]);
  const state: SessionState = {
    starting: false,
    config,
    commands: [],
    usage: null,
    queue: [],
    tasks: [],
    notes: [],
    bench: { tabs: [], canReopen: false },
  };
  expect(stateChange({ sessionUpdate: "current_mode_update", currentModeId: "code" }, state)?.config).toMatchObject([
    { id: "mode", currentValue: "code" },
  ]);
});

test("an agent is told of a choice in the way it knows: by its mode or model, or as one of its settings", async () => {
  const asked: [string, unknown][] = [];
  const agent = {
    request: (async (method: string, params: unknown) => {
      asked.push([method, params]);
      return { configOptions: [] };
    }) as never,
  };
  const models = {
    currentModelId: "auto",
    availableModels: [
      { modelId: "auto", name: "Auto" },
      { modelId: "pro", name: "Pro" },
    ],
  };
  const older = configOf({ modes, models } as Parameters<typeof configOf>[0]);
  expect(older.map(({ category, currentValue }) => [category, currentValue])).toEqual([
    ["mode", "ask"],
    ["model", "auto"],
  ]);
  const chosen = await choose(agent, "s", () => older, ["model", "pro"]);
  expect(chosen.map(({ currentValue }) => currentValue)).toEqual(["ask", "pro"]);
  await choose(agent, "s", () => older, ["mode", "code"]);
  // One that has settings may call one of them the same.
  const own = configOf({ configOptions: older.map(({ _meta, ...option }) => option), modes });
  await choose(agent, "s", () => own, ["mode", "code"]);
  expect(asked).toEqual([
    ["session/set_model", { sessionId: "s", modelId: "pro" }],
    ["session/set_mode", { sessionId: "s", modeId: "code" }],
    ["session/set_config_option", { sessionId: "s", configId: "mode", value: "code" }],
  ]);
});

test("a page gets the name and the words of a command, and which are the skills that Claude Code and Codex mark", () => {
  const command = (name: string, air: object = {}) => ({
    ...{ name, description: "Does it. ".repeat(100), input: { hint: "what" } },
    _meta: { jetbrains: { air: { version: 1, ...air } } },
  });
  const { commands } = toldState({
    commands: [
      command("compact"),
      command("pdf", { kind: "skill" }),
      command("plan", { commandAction: "plan" }),
      command("$deploy", { skillPath: "/skills/deploy/SKILL.md" }),
    ],
  });
  const description = "Does it. ".repeat(100).slice(0, 400);
  expect(commands).toEqual([
    { name: "compact", description },
    { name: "pdf", description, isSkill: true },
    { name: "plan", description },
    { name: "$deploy", description, isSkill: true },
  ]);
});

test("a new chat gets the model chosen last, as long as the agent still has it", () => {
  const options = [{ group: "g", name: "G", options: [{ value: "free", name: "Free" }] }];
  const config = [
    { id: "m", name: "Model", category: "model", type: "select" as const, currentValue: "paid", options },
  ];
  expect(sameAs(config, "model", "free")).toEqual(["m", "free"]);
  expect(sameAs(config, "model", "gone")).toBeUndefined();
  expect(sameAs([], "model", "free")).toBeUndefined();
  expect(sameAs(config, "thought_level", "free")).toBeUndefined();
});

test("the mode that asks for nothing stays among the agent's own, until the person or the agent chooses another", () => {
  const now = (currentModeId: string, isOn: boolean) =>
    withBypass(configOf({ modes: { ...modes, currentModeId } }), isOn);
  const names = [{ value: "ask" }, { value: "code" }, { value: "bypassPermissions" }];
  const on = now("code", true);
  expect(on).toMatchObject([{ currentValue: "bypassPermissions", options: names }]);
  expect(withBypass(on, true)).toEqual(on);
  expect(withBypass(on, false)).toMatchObject([{ currentValue: "code", options: names }]);
  expect(now("ask", true)).toMatchObject([{ currentValue: "ask" }]);
});

test("an agent with such a mode keeps its own, and one without any modes gets ours, of which it hears nothing", async () => {
  const offers = (...ids: string[]) =>
    configOf({ modes: { currentModeId: ids[0]!, availableModes: ids.map((id) => ({ id, name: id })) } });
  for (const own of ["bypassPermissions", "bypass_permissions", "agent-full-access"])
    expect(withBypass(offers("default", own), true)).toEqual(offers("default", own));
  const behind = (...ids: string[]) => modeBehind(withBypass(offers(...ids), true)[0]);
  expect(behind("plan", "default", "yolo")).toBe("default");
  expect(behind("ask", "agent", "plan")).toBe("agent");
  expect(behind("plan")).toBeUndefined();

  const on = withBypass(configOfNew({}), true);
  // Opened again it may tell nothing: then only ours is known.
  expect(configOfOpened({}, [...offers("work"), ...on])).toEqual(on);
  expect([isBypassed(on), isBypassedByUs(on)]).toEqual([true, true]);
  const nobody = { request: () => Promise.reject(new Error("The agent was asked")) } as never;
  const off = await choose(nobody, "s", () => on, ["veynode.mode", "default"]);
  expect(isBypassed(withBypass(off, false))).toBe(false);
});

test("a session at rest shows the models its agent has now, if the chosen one is still there", () => {
  const models = (currentValue: string, ...names: string[]) => ({
    id: "model",
    name: "Model",
    type: "select" as const,
    currentValue,
    options: names.map((name) => ({ value: name.split(" ")[0] ?? name, name })),
  });
  const now = models("fable", "opus 5.6", "fable 5.2");
  expect(withModels([models("opus", "opus 5.5")], now)).toEqual([models("opus", "opus 5.6", "fable 5.2")]);
  const gone = [models("haiku", "haiku 5.5")];
  expect(withModels(gone, now)).toEqual(gone);
  expect(withModels(gone, undefined)).toEqual(gone);
});

test("what is said and done is history, not state", () => {
  const state: SessionState = {
    starting: false,
    config: [],
    commands: [],
    usage: null,
    queue: [],
    tasks: [],
    notes: [],
    bench: { tabs: [], canReopen: false },
  };
  const text = { type: "text" as const, text: "Hi" };
  expect(stateChange({ sessionUpdate: "agent_message_chunk", content: text }, state)).toBeUndefined();
});

test("a tool's result is kept once", () => {
  const repeat = { claudeCode: { toolName: "Edit", toolResponse: { originalFile: "…" } } };
  expect(
    withoutRepeats({ sessionUpdate: "tool_call_update", toolCallId: "t", status: "completed", _meta: repeat }),
  ).toEqual({
    sessionUpdate: "tool_call_update",
    toolCallId: "t",
    status: "completed",
    _meta: { claudeCode: { toolName: "Edit" } },
  });
  expect(withoutRepeats({ sessionUpdate: "tool_call_update", toolCallId: "t", _meta: repeat })).toBeUndefined();
  const output = { ...repeat, terminal_output: { data: "ok" } };
  expect(withoutRepeats({ sessionUpdate: "tool_call_update", toolCallId: "t", _meta: output })).toBeDefined();
});

test("Codex with full access counts as one that asks for nothing, and in its other modes not", () => {
  const availableModes = ["read-only", "agent", "agent-full-access"].map((id) => ({ id, name: id }));
  const isFree = (currentModeId: string) => isBypassed(configOf({ modes: { availableModes, currentModeId } }));
  expect(availableModes.map(({ id }) => isFree(id))).toEqual([false, false, true]);
});
