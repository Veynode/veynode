import { beforeEach, expect, test } from "bun:test";
import type { AppCall, AppTool, SessionEntry, SessionEvent } from "@veynode/protocol";

import { Allowances } from "./allowances";
import { Consent } from "./consent";
import { openAppTool } from "./open-app-tool";
import type { AppPageOpen } from "./open-apps";
import type { McpServers } from "./servers";
import { type AppsSession, SessionApps } from "./session-apps";
import { runTool } from "./tool";

let log: SessionEntry[];
let coming: AppCall[][];
let asked: string[];
let answer: string;
let onlyReads: boolean;
let apps: SessionApps;
let returns: ReturnType<typeof Promise.withResolvers<object>>;

const draw = { name: "draw", inputSchema: { type: "object" }, _meta: { ui: { resourceUri: "ui://my draw/page" } } };
/** Its name has a space, for which Claude Code puts another sign. */
const server = {
  ...{ name: "my draw", id: "1", brings: ["draw"], hold: () => {} },
  tools: async () => [draw],
  view: async () => ({ html: "<p>" }),
  call: () => returns.promise,
};
const DRAW = "mcp__my_draw__draw";

beforeEach(() => {
  [log, coming, asked, answer, onlyReads, returns] = [[], [], [], "once", false, Promise.withResolvers()];
  const servers = { on: () => [server], get: () => server, all: () => [server] } as unknown as McpServers;
  apps = new SessionApps(servers, {
    ...{ id: "chat", others: () => [], allowances: new Allowances() },
    events: (...types: string[]) => (log as SessionEvent[]).filter(({ type }) => types.includes(type)),
    log: (entry: SessionEntry) => void log.push(entry),
    keepView: () => "view",
    onComing: (now: AppCall[]) => void coming.push(now),
    onUse: () => {},
    onNotes: () => {},
  } as unknown as AppsSession);
});

const settled = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

test("an App comes while the agent writes what it is to show, and is the same one when its call comes", async () => {
  apps.writing("call", "mcp__my_draw__other", {});
  apps.writing("call", DRAW, {});
  apps.writing("call", DRAW, { shapes: ["cir"] });
  await settled();
  apps.writing("call", DRAW, { shapes: ["circle"] });
  expect(coming.map(([one]) => one?.input)).toEqual([{ shapes: ["cir"] }, { shapes: ["circle"] }]);
  const [early] = apps.coming;
  expect(apps.tab(early!.id)).toEqual({ title: "draw", server: "my draw" });

  const running = apps.run(server as never, "draw", { shapes: ["circle", "square"] }, { toolCallId: "call" });
  await settled();
  expect(log).toEqual([{ type: "app", app: { ...early!, input: { shapes: ["circle", "square"] } } }]);
  expect([apps.coming, coming.at(-1)]).toEqual([[], []]);
  // The end of the call finds nothing more to do.
  apps.unwritten("call");
  returns.resolve({ content: [] });
  await running;
  await settled();
  expect(log[1]).toMatchObject({ type: "app_result", appId: early!.id, result: { content: [] } });
});

test("an App whose call never comes goes, but not from the person who has opened it", async () => {
  apps.writing("a", DRAW, {});
  apps.writing("b", DRAW, {});
  await settled();
  const [a, b] = apps.coming;
  apps.keep([{ id: "tab", kind: "app", appId: b!.id, title: "draw", server: "my draw" }]);
  apps.unwritten("a");
  expect([apps.coming, log]).toEqual([[b!], []]);
  apps.unwritten();
  expect(apps.coming).toEqual([]);
  expect(log.map((entry) => ("app" in entry ? entry.app : entry))).toEqual([
    b!,
    { type: "app_result", appId: b!.id, result: null },
  ]);
  expect(() => apps.tab(a!.id)).toThrow("not in the chat");
});

const tools: AppTool[] = [
  { name: "look", inputSchema: {}, reads: true },
  { name: "wipe", inputSchema: {} },
];
type Said = { page: string; tool: string };
function pageCalled(page: string, said: Said[], isMute = false): AppPageOpen {
  const its: AppPageOpen = {
    ask: ({ call, tool }) => {
      said.push({ page, tool });
      if (!isMute) apps.answer(its, call, { result: { content: [{ type: "text", text: `${tool} on ${page}` }] } });
    },
  };
  return its;
}

function withOpenApp() {
  log.push({
    type: "app",
    app: { ...{ id: "a", server: "my draw", tool: "draw", title: "Draw", view: "view" }, input: {}, toolCallId: "t" },
  });
  const consent = new Consent();
  const tool = openAppTool({
    apps: () => apps.withTools,
    run: apps.callOpen,
    allowanceOf: (app, name) => apps.allowanceOf(app, name),
    consent,
    ask: async (title) => (asked.push(title), answer),
    onlyReads: () => onlyReads,
  });
  return async (args: object) => {
    const { content } = await runTool([tool], "use_open_app", args as Record<string, unknown>);
    return content.map((block) => (block.type === "text" ? block.text : block.type)).join("\n");
  };
}

test("the agent uses an App where the person used it last, and asks before it changes something there", async () => {
  const use = withOpenApp();
  const said: Said[] = [];
  expect(await use({})).toContain("No App");
  const [mac, phone] = [pageCalled("mac", said), pageCalled("phone", said)];
  apps.hasTools("a", mac, tools);
  apps.hasTools("a", phone, tools);
  expect(JSON.parse(await use({}))).toMatchObject([{ app: "a", title: "Draw", tools: [{ name: "look" }, {}] }]);
  expect(await use({ tool: "look" })).toBe("look on phone");
  expect(asked).toEqual([]);
  // They have gone on with it there.
  apps.hasTools("a", mac, tools);
  expect(await use({ app: "a", tool: "wipe" })).toBe("wipe on mac");
  expect(asked).toEqual(["Draw: wipe"]);
  apps.leave(mac);
  answer = "no";
  expect(await use({ tool: "wipe", arguments: { all: true } })).toContain("did not allow");
  onlyReads = true;
  expect(await use({ tool: "wipe" })).toContain("only reads");
  expect(said.map(({ page, tool }) => `${page} ${tool}`)).toEqual(["phone look", "mac wipe"]);
});

test("a call ends with the page that was asked, and only that one can answer it", async () => {
  const use = withOpenApp();
  const page = pageCalled("mac", [], true);
  let call = "";
  apps.hasTools("a", { ask: (one) => (call = one.call) }, tools);
  const first = use({ tool: "look" });
  await settled();
  apps.answer(page, call, { result: { content: [{ type: "text", text: "not asked" }] } });
  apps.hasTools("a", page, tools);
  const second = use({ tool: "look" });
  await settled();
  apps.leave(page);
  expect(await second).toBe("The App was closed");
  expect(await Promise.race([first, settled().then(() => "waits")])).toBe("waits");
});

test("the agent is told once with the next message which open App has tools", async () => {
  withOpenApp();
  apps.hasTools("a", pageCalled("mac", []), tools);
  const told = () => apps.takeNotes().blocks.map((block) => block.type === "text" && block.text);
  expect(told()).toEqual([
    '<app name="Draw" server="my draw">\nThe person has it open. use_open_app can use in it: look, wipe\n</app>',
  ]);
  expect(told()).toEqual([]);
});
