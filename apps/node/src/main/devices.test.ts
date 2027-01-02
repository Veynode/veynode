import {
  type Computer,
  type Method,
  type NodeMessage,
  type Params,
  readFrame,
  type Results,
  type SessionEvent,
} from "@veynode/protocol";
import { afterAll, afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Elsewhere } from "../acp/claude-elsewhere";
import { KnownAgents } from "../acp/known-agents";
import { Desktop, freePort } from "../bench/desktop";
import { TerminalClient } from "../bench/terminal-client";
import { Terminals } from "../bench/terminals";
import { WebPages } from "../bench/web/pages";
import { McpConfigStore } from "../mcp/config";
import { serve, type ServerOptions } from "../server";
import { LostAnswer, Others } from "../server/others";
import { AccountStore } from "../store/account-store";
import { ConfigStore } from "../store/config";
import { FolderIconStore } from "../store/folder-icons";
import { ScheduledStore } from "../store/scheduled-store";
import { PushStore } from "../store/push-store";
import { SessionStore } from "../store/session-store";
import { SuggestedApps } from "../store/suggested-apps";
import { serveGateway } from "./gateway";

const ORIGIN = "http://127.0.0.1:5330";
let url: string;
const ends: (() => unknown)[] = [];

/** Does with Veynode's tools what the end of its prompt says, one call after the other, and those that are `late` after its turn. */
const AGENT = `
import { agent, methods, ndJsonStream, McpOverAcpCaller } from ${JSON.stringify(import.meta.resolve("@agentclientprotocol/sdk/unstable"))};
const caller = new McpOverAcpCaller();
let servers = [];
let stopReason = "end_turn";
agent({ name: "fake" })
  .onNotification(methods.agent.mcp.message, caller.handleNotification)
  .onNotification(methods.agent.session.cancel, () => void (stopReason = "cancelled"))
  .onRequest(methods.agent.initialize, () => ({ protocolVersion: 1, agentCapabilities: { loadSession: true, mcpCapabilities: { acp: true } } }))
  .onRequest(methods.agent.session.load, async ({ params: { sessionId }, client }) => {
    const { appendFileSync, existsSync } = await import("node:fs");
    appendFileSync(process.argv[1] + ".loads", "1");
    if (existsSync(process.argv[1] + ".mute")) throw new Error("No");
    // What was said here, and then in a terminal.
    for (const [sessionUpdate, text] of [["user_message_chunk", "[]"], ["user_message_chunk", "And the footer"], ["agent_message_chunk", "Done"]])
      await client.notify(methods.client.session.update, { sessionId, update: { sessionUpdate, messageId: text, content: { type: "text", text } } });
    return {};
  })
  .onRequest(methods.agent.session.new, ({ params }) => ((servers = params.mcpServers), { sessionId: "s1" }))
  .onRequest(methods.agent.session.prompt, async ({ params: { sessionId, prompt }, client }) => {
    const call = (name, args) => caller.request(client, servers[0].serverId, "tools/call", { name, arguments: args }, { sessionId, toolCallId: "t1" });
    stopReason = "end_turn";
    for (const [name, args, late] of JSON.parse(prompt.at(-1).text)) {
      if (late) {
        setTimeout(() => call(name, args), 50);
        continue;
      }
      if (name === "step") {
        const update = { sessionUpdate: "tool_call", toolCallId: crypto.randomUUID(), title: "Step", ...args };
        await client.notify(methods.client.session.update, { sessionId, update });
        continue;
      }
      const { result } = await call(name, args);
      const update = { sessionUpdate: "agent_message_chunk", content: { type: "text", text: result.content[0].text + "\\n" } };
      await client.notify(methods.client.session.update, { sessionId, update });
    }
    return { stopReason };
  })
  .connect(ndJsonStream(new WritableStream({ write: (chunk) => void process.stdout.write(chunk) }), Bun.stdin.stream()));
`;
/** Stands for agent-desktop. A click on @s1:e9 never ends. */
const SCREEN = `#!${process.execPath}
if (process.argv[2] === "session") {
  console.log(JSON.stringify({ ok: true, data: { session_id: "s1", name: "veynode", ended_at: null, sessions: [] } }));
  process.exit();
}
const say = (id, result) => console.log(JSON.stringify({ jsonrpc: "2.0", id, result }));
require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) return;
  if (method === "initialize")
    return say(id, { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "fake", version: "1" } });
  if (method !== "tools/call") return console.log(JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32601, message: "No" } }));
  if (params.arguments.ref_id === "@s1:e9") return;
  const data =
    params.name === "desktop_permissions"
      ? { accessibility: { state: "granted" }, screen_recording: { state: "granted" } }
      : { disposition: { delivery: "delivered_verified" } };
  say(id, { content: [{ type: "text", text: JSON.stringify({ ok: true, data }) }] });
});
`;
afterAll(async () => {
  for (const end of ends.toReversed()) await end();
});

function folder(): string {
  const home = mkdtempSync(join(tmpdir(), "veynode-devices-"));
  ends.push(() => rmSync(home, { recursive: true, force: true }));
  return home;
}

function computer(more: Partial<ServerOptions> = {}) {
  const home = folder();
  const node = serve({
    port: 0,
    key: "",
    origins: [ORIGIN],
    agents: new KnownAgents([], home),
    store: new SessionStore(home),
    folderIcons: new FolderIconStore(home),
    scheduled: new ScheduledStore(home),
    pushes: new PushStore(home),
    mcpServers: new McpConfigStore(home),
    ownPrograms: { git: ["not-started"] },
    terminals: new TerminalClient(home, []),
    desktop: new Desktop(home, () => undefined),
    web: new WebPages({ home, own: join(home, "electron"), program: "", page: "" }),
    account: new AccountStore(home),
    gateway: url,
    config: new ConfigStore(home),
    suggested: new SuggestedApps(home),
    // They meet only through the relay.
    peers: { port: 0, addresses: () => [] },
    ...more,
  });
  ends.push(node.stop);
  return node;
}

/** A page of this computer, that shows it or another one. */
function page(node: ReturnType<typeof serve>, of?: string, since?: string) {
  const query = new URLSearchParams({ ...(of && { computer: of }), ...(since && { since }) });
  const socket = new WebSocket(`ws://127.0.0.1:${node.port}/link?${query}`, {
    headers: { origin: ORIGIN },
  } as unknown as string[]);
  const messages: NodeMessage[] = [];
  const bytes: ArrayBuffer[] = [];
  let told = () => {};
  socket.binaryType = "arraybuffer";
  socket.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => {
    if (typeof data !== "string") return void bytes.push(data);
    messages.push(JSON.parse(data) as NodeMessage);
    told();
  };
  const closed = new Promise<number>((resolve) => (socket.onclose = ({ code }) => resolve(code)));
  const until = async <T>(find: () => T | undefined): Promise<T> => {
    for (;;) {
      const found = find();
      if (found !== undefined) return found;
      await new Promise<void>((resolve) => (told = resolve));
    }
  };
  let id = 0;
  return {
    closed,
    /** What came on channels. */
    bytes,
    /** The first message that has this, since the last \`forget\`. */
    heard: <T>(pick: (message: NodeMessage) => T | undefined) =>
      until(() => messages.map(pick).find((one) => one !== undefined)),
    forget: () => void messages.splice(0),
    hello: () => until(() => messages.find((one) => "event" in one && one.event === "hello")),
    /** Once the last that was said of the others is this. */
    others: (is: (computers: Computer[]) => boolean) =>
      until(() => {
        const last = messages.findLast((one) => "computers" in one);
        return last && "computers" in last && is(last.computers) ? last.computers : undefined;
      }),
    ask: async <M extends Method>(method: M, params: Params<M>): Promise<Results[M]> => {
      const own = ++id;
      socket.send(JSON.stringify({ id: own, method, params }));
      const answer = await until(() => messages.find((one) => "id" in one && one.id === own));
      if ("error" in answer) throw new Error(answer.error);
      return (answer as unknown as { result: Results[M] }).result;
    },
  };
}

// Each has its own: one lets only so many sign up at a time.
beforeEach(() => {
  const port = freePort();
  url = `http://127.0.0.1:${port}`;
  const gateway = serveGateway({
    ...{ port, host: "127.0.0.1", url, home: folder(), web: undefined },
    ...{ isOpen: true, trustsProxy: false },
  });
  ends.push(gateway.stop);
});

test("the computers of an account show each other from anywhere, until one is removed", async () => {
  const [mac, mini] = [computer(), computer()];
  const [atMac, atMini] = [page(mac), page(mini)];
  await Promise.all([atMac.hello(), atMini.hello()]);
  await atMini.ask("config/set", { name: "Mini" });
  await atMac.ask("account/sign_up", { email: "ada@example.com", password: "correct horse battery" });
  const { code } = await atMac.ask("account/login_code", {});
  await atMini.ask("account/join", { code });

  await atMac.others(([one]) => one?.name === "Mini" && one.online);
  await atMini.ask("config/set", { name: "Studio" });
  const [studio] = await atMac.others(([one]) => one?.name === "Studio");
  const there = page(mac, studio!.id);
  const hello = await there.hello();
  expect(hello).toMatchObject({ config: { name: "Studio" }, computers: [] });
  const { toldAs } = hello as Extract<NodeMessage, { event: "hello" }>;
  // What it had last goes along to there.
  expect(await page(mac, studio!.id, toldAs).hello()).toMatchObject({ sessions: [], gone: [] });
  await there.ask("config/set", { name: "Mini" });
  await atMac.others(([one]) => one?.name === "Mini");
  await expect(there.ask("account/read", {})).rejects.toThrow("Only Veynode on that computer");

  const [{ id }] = (await atMini.others(([one]) => one?.online === true)) as [Computer];
  const back = page(mini, id);
  await back.hello();
  await atMac.ask("account/remove_device", { id: studio!.id });
  expect(await Promise.all([there.closed, back.closed])).toEqual([1013, 1013]);
  await Promise.all([atMac.others((all) => all.length === 0), atMini.others((all) => all.length === 0)]);
  expect(await atMini.ask("account/read", {})).toBeNull();
  expect(await page(mini, id).closed).toBe(1013);

  await atMini.ask("account/join", await atMac.ask("account/login_code", {}));
  await atMac.others(([one]) => one?.online === true);
  await mini.stop();
  await atMac.others(([one]) => one?.online === false);
});

test("an agent uses the apps of another computer once the person allowed it in its chat, until they press Stop there", async () => {
  const [home, away] = [folder(), folder()];
  writeFileSync(join(home, "agent.ts"), AGENT);
  writeFileSync(join(away, "agent-desktop"), SCREEN, { mode: 0o700 });
  const command = () => [process.execPath, join(home, "agent.ts")];
  const mac = computer({ agents: new KnownAgents([{ id: "fake", name: "Fake", command, signIn: "" }], home) });
  const mini = computer({ agentDesktop: join(away, "agent-desktop") });
  const [atMac, atMini] = [page(mac), page(mini)];
  await Promise.all([atMac.hello(), atMini.hello()]);
  await atMini.ask("config/set", { name: "Mini", computerUse: true });
  await atMac.ask("account/sign_up", { email: "grace@example.com", password: "correct horse battery" });
  await atMini.ask("account/join", await atMac.ask("account/login_code", {}));
  await atMac.others(([one]) => one?.name === "Mini" && one.online);

  const { id: sessionId } = await atMac.ask("session/create", { agent: "fake", config: {} });
  await atMac.ask("session/open", { sessionId, after: 0 });
  const entry = <T>(pick: (one: SessionEvent) => T | undefined) =>
    atMac.heard((message) =>
      "event" in message && message.event === "log"
        ? message.entries.map(pick).find((one) => one !== undefined)
        : undefined,
    );
  const said = (words: string) =>
    entry((one) => (one.type === "update" && JSON.stringify(one.update).includes(words) ? true : undefined));
  const ended = () => entry((one) => (one.type === "turn_end" ? one.stopReason : undefined));
  const using = (is: boolean) =>
    atMini.heard((one) =>
      "event" in one && one.event === "computer_use" && (one.using !== null) === is ? true : undefined,
    );
  const click = (ref: string, ...late: true[]) => ["computer_click", { ref, computer: "Mini" }, ...late];
  const prompt = async (...calls: unknown[]) => {
    for (const { forget } of [atMac, atMini]) forget();
    await atMac.ask("session/prompt", {
      sessionId,
      id: crypto.randomUUID(),
      prompt: [{ type: "text", text: JSON.stringify(calls) }],
    });
  };
  const allow = async () => {
    const { requestId, toolCall } = await entry((one) => (one.type === "permission" ? one : undefined));
    expect(JSON.stringify(toolCall)).toContain("Use Mini");
    await atMac.ask("session/answer", { sessionId, requestId, answer: { kind: "option", optionId: "always" } });
  };

  await prompt(["computer_list", {}], click("@s1:e1"), click("@s1:e9"));
  await said("Mini");
  await allow();
  await said("Done");
  await using(true);
  await atMini.ask("computer_use/stop", {});
  expect(await ended()).toBe("cancelled");
  await using(false);

  // The person is asked again, and Stop also ends what the agent goes on with when its turn is over.
  await prompt(click("@s1:e1"), click("@s1:e1", true));
  await allow();
  expect(await ended()).toBe("end_turn");
  atMini.forget();
  await using(true);
  atMini.forget();
  await atMac.ask("session/cancel", { sessionId });
  await using(false);
});

/** A chat on a Mac, in a repository with a change that is not committed, and another computer of the account, a Mini. */
async function twoWithChat(ofMini: Partial<ServerOptions> = {}) {
  const [home, git, clone] = [folder(), realpathSync(folder()), realpathSync(folder())];
  writeFileSync(join(home, "agent.ts"), AGENT);
  const command = () => [process.execPath, join(home, "agent.ts")];
  const loads = join(home, "agent.ts.loads");
  /** How often an agent was asked for all that was said in a session, and whether it says it. */
  const read = {
    times: () => (existsSync(loads) ? readFileSync(loads, "utf8").length : 0),
    fails: () => writeFileSync(join(home, "agent.ts.mute"), ""),
  };
  /** How another program has the session of the chat on the Mac. */
  const terminal: { now?: Elsewhere } = {};
  const agents = (id: string, name: string) => {
    const elsewhere = async () => (id === "one" ? terminal.now : undefined);
    return new KnownAgents([{ id, name, command, signIn: "", elsewhere }], folder());
  };
  const run = (cwd: string, ...args: string[]) => {
    const me = ["-c", "user.name=Ann", "-c", "user.email=ann@example.com", "-c", "commit.gpgsign=false"];
    const { exitCode, stderr } = Bun.spawnSync(["git", ...me, ...args], { cwd });
    if (exitCode !== 0) throw new Error(stderr.toString());
  };
  const [here, there] = [join(git, "deck"), join(clone, "deck")];
  mkdirSync(join(here, "src"), { recursive: true });
  writeFileSync(join(here, "src", "one"), "one");
  run(here, "init", "-q");
  run(here, "add", ".");
  run(here, "commit", "-qm", "First");

  const [mac, mini] = [
    computer({ agents: agents("one", "One") }),
    computer({ agents: agents("two", "Two"), ...ofMini }),
  ];
  const [atMac, atMini] = [page(mac), page(mini)];
  await Promise.all([atMac.hello(), atMini.hello()]);
  await atMini.ask("config/set", { name: "Mini" });
  await atMac.ask("config/set", { name: "Mac" });
  await atMac.ask("account/sign_up", { email: "mary@example.com", password: "correct horse battery" });
  await atMini.ask("account/join", await atMac.ask("account/login_code", {}));
  const [{ id: to }] = (await atMac.others(([one]) => one?.name === "Mini" && one.online)) as [Computer];
  expect(await page(mini).hello()).toMatchObject({ device: to });

  const say = async (at: typeof atMac, sessionId: string) => {
    const { length } = (await at.ask("session/open", { sessionId, after: 0 })).events;
    const prompt = [{ type: "text" as const, text: "[]" }];
    await at.ask("session/prompt", { sessionId, id: crypto.randomUUID(), prompt });
    let last: SessionEvent | undefined;
    while (last?.type !== "turn_end") {
      last = (await at.ask("session/open", { sessionId, after: 0 })).events.slice(length).at(-1);
      if (last?.type === "error") throw new Error(last.message);
      await Bun.sleep(20);
    }
  };
  const begin = async (at: typeof atMac, agent: string, cwd: string) => {
    const { id: sessionId } = await at.ask("session/create", { agent, cwd, config: {} });
    await say(at, sessionId);
    return sessionId;
  };
  const sessionId = await begin(atMac, "one", join(here, "src"));
  writeFileSync(join(here, "src", "new"), "new");
  const chatOf = async (node: typeof mac) => (await page(node).hello()) as Extract<NodeMessage, { event: "hello" }>;

  /** Gives the other one a copy of the repository, which it knows by a chat in it. */
  const cloneTo = async (at: typeof atMac, agent: string, copy: string) => {
    run(home, "clone", "-q", here, copy);
    await begin(at, agent, copy);
  };
  return { mac, mini, atMac, atMini, to, here, there, sessionId, agents, terminal, read, run, say, chatOf, cloneTo };
}

test("a chat goes on at another computer with what was not committed, and is archived here once it is there", async () => {
  const { mac, mini, atMac, atMini, to, here, there, sessionId, run, say, chatOf, cloneTo } = await twoWithChat();
  await expect(atMac.ask("session/move", { sessionId, to, into: "beside" })).rejects.toThrow("not found on Mini");
  expect((await chatOf(mac)).sessions[0]!.archivedAt).toBeUndefined();

  await cloneTo(atMini, "two", there);
  await atMac.ask("session/pin", { sessionId, pinned: true });
  const moved = await atMac.ask("session/move", { sessionId, to, into: "beside" });
  expect(moved).toMatchObject({ agent: "two", status: "idle" });
  const pinOf = async (at: typeof mac, id: string) =>
    (await chatOf(at)).sessions.find((one) => one.id === id)!.pinnedAt;
  expect(await pinOf(mini, moved.id)).toBeNumber();
  await atMini.ask("session/pin", { sessionId: moved.id, pinned: false });
  expect(moved.cwd).toMatch(/deck-[\w-]+\/src$/);
  expect(readFileSync(join(moved.cwd, "new"), "utf8")).toBe("new");
  expect(existsSync(join(there, "src", "new"))).toBe(false);

  const typesOf = ({ events }: { events: SessionEvent[] }) => events.map(({ type }) => type);
  expect(typesOf(await atMini.ask("session/open", { sessionId: moved.id, after: 0 }))).toEqual([
    "prompt",
    "turn_end",
    "branch",
  ]);
  const { events } = await atMac.ask("session/open", { sessionId, after: 0 });
  expect(events.at(-1)).toMatchObject({ type: "moved", sessionId: moved.id, computer: "Mini" });
  expect((await chatOf(mac)).sessions.find(({ id }) => id === sessionId)!.archivedAt).toBeNumber();

  // Back again, into the same chat and folder, with what was done there. The folder is not clean, but as it was.
  const toMac = { sessionId: moved.id, to: ((await page(mac).hello()) as { device?: string }).device! };
  await say(atMini, moved.id);
  writeFileSync(join(moved.cwd, "one"), "two");
  run(moved.cwd, "commit", "-qam", "Second");
  const places = await atMini.ask("session/places", toMac);
  expect(places).toMatchObject({ copy: here, taken: "changes", back: { chat: sessionId, folder: here } });
  await expect(atMini.ask("session/move", { ...toMac, into: "copy" })).rejects.toThrow("not committed");
  writeFileSync(join(here, "src", "mine"), "mine");
  expect(await atMini.ask("session/places", toMac)).toMatchObject({ back: { taken: "changes" } });
  await expect(atMini.ask("session/move", { ...toMac, into: "back" })).rejects.toThrow("Mac has changed since");
  rmSync(join(here, "src", "mine"));
  const again = await atMini.ask("session/move", { ...toMac, into: "back" });
  expect(again).toMatchObject({ id: sessionId, agent: "one", cwd: join(here, "src") });
  expect(again.archivedAt).toBeUndefined();
  expect(await pinOf(mac, sessionId)).toBeUndefined();
  expect(readFileSync(join(here, "src", "one"), "utf8")).toBe("two");
  expect(readFileSync(join(here, "src", "new"), "utf8")).toBe("new");
  const now = (await atMac.ask("session/open", { sessionId, after: 0 })).events;
  expect(typesOf({ events: now })).toEqual(["prompt", "turn_end", "moved", "agent", "prompt", "turn_end", "branch"]);
  expect(now.map(({ seq }) => seq)).toEqual([1, 2, 3, 4, 5, 6, 7]);

  // And there once more, where it was.
  await say(atMac, sessionId);
  writeFileSync(join(here, "src", "one"), "three");
  const once = await atMac.ask("session/move", { sessionId, to, into: "back" });
  expect(once).toMatchObject({ id: moved.id, cwd: moved.cwd });
  expect(readFileSync(join(moved.cwd, "one"), "utf8")).toBe("three");
  expect((await chatOf(mini)).sessions.map(({ id }) => id)).toContain(moved.id);

  // Who goes on in the old one has two chats from then on.
  await atMac.ask("session/archive", { sessionId, archived: false });
  await say(atMac, sessionId);
  expect(await atMini.ask("session/places", toMac)).toMatchObject({ back: { taken: "chat" } });
});

describe("a project that is not on the other computer yet", () => {
  const kept = (home: string) => ({
    ...{ store: new SessionStore(home), account: new AccountStore(home), config: new ConfigStore(home) },
  });
  const typesOf = (events: SessionEvent[]) => events.map(({ type }) => type);

  test("comes with its first message, which waits for it, also over a restart, and is sent once", async () => {
    const [data, home] = [folder(), realpathSync(folder())];
    const never = new Promise<boolean>(() => {});
    const { mini, atMac, atMini, here, agents } = await twoWithChat({
      ...kept(data),
      machine: { home, hasGit: () => never },
    });
    writeFileSync(join(here, ".gitignore"), ".env\n");
    writeFileSync(join(here, ".env"), "KEY=1");
    const about = (await atMac.ask("project/about", { path: join(here, "src") }))!;
    expect(about).toMatchObject({ name: "deck", path: here, within: "src", changes: 2, env: [".env"] });
    const from = (await atMini.others(([one]) => one?.online === true))[0]!.id;
    const set = {
      ...{ id: crypto.randomUUID(), from, path: about.path, within: about.within, name: about.name },
      ...{ changes: true, env: true, install: true, agent: "two", config: {} },
      ...{ prompt: [{ type: "text" as const, text: "[]" }], promptId: "first" },
    };
    const chat = await atMini.ask("session/set_up", set);
    // Once more, as if the answer had been lost.
    expect((await atMini.ask("session/set_up", set)).id).toBe(chat.id);
    expect(chat).toMatchObject({ cwd: join(home, "deck", "src"), title: "[]", settingUp: { project: "deck" } });
    const { state, events } = await atMini.ask("session/open", { sessionId: chat.id, after: 0 });
    expect(events).toEqual([]);
    expect(state.queue.map(({ id }) => id)).toEqual(["first"]);
    expect(state.setup).toMatchObject({ is: "going", steps: [{}, { kind: "env" }, { kind: "install" }] });
    await atMini.ask("session/prompt", { sessionId: chat.id, id: "second", prompt: [{ type: "text", text: "[]" }] });
    await mini.stop();

    const again = page(computer({ agents: agents("two", "Two"), ...kept(data), machine: { home } }));
    await again.hello();
    let all: SessionEvent[] = [];
    while (all.at(-1)?.type !== "turn_end") {
      all = (await again.ask("session/open", { sessionId: chat.id, after: 0 })).events;
      await Bun.sleep(20);
    }
    expect(typesOf(all)).toEqual(["prompt", "prompt", "setup", "turn_end"]);
    expect(all.flatMap((one) => (one.type === "prompt" ? [one.id] : []))).toEqual(["first", "second"]);
    // There is nothing to install.
    expect(all[2]).toMatchObject({ setup: { is: "done", steps: [{ is: "done" }, { is: "done" }, { is: "skipped" }] } });
    for (const [path, text] of [
      ["src/one", "one"],
      ["src/new", "new"],
      [".env", "KEY=1"],
    ] as const)
      expect(readFileSync(join(home, "deck", path), "utf8")).toBe(text);
    const after = await again.ask("session/open", { sessionId: chat.id, after: 0 });
    expect(after.state.setup ?? null).toBeNull();
  });

  test("goes ahead of a chat that is to go on there", async () => {
    const home = realpathSync(folder());
    const { atMac, atMini, to, here, sessionId } = await twoWithChat({ machine: { home } });
    await atMac.ask("session/open", { sessionId, after: 0 });
    const bring = { id: crypto.randomUUID() };
    await atMac.ask("session/move_when_done", { sessionId, to, into: "copy", bring });
    const moved = await atMini.heard((one) =>
      "session" in one && one.session.agent === "two" ? one.session : undefined,
    );
    expect(moved.cwd).toBe(join(home, "deck", "src"));
    expect(readFileSync(join(moved.cwd, "new"), "utf8")).toBe("new");
    expect(existsSync(join(here, "src", "new"))).toBe(true);
    await atMac.heard((one) => ("session" in one && one.session.archivedAt !== undefined ? true : undefined));
    const { state, events } = await atMac.ask("session/open", { sessionId, after: 0 });
    expect(state.setup ?? null).toBeNull();
    expect(events.at(-1)!.type).toBe("moved");
  });
});

describe("when the connection is lost before the other computer answers", () => {
  const { ask } = Others.prototype;
  /** Fails for these, after they were done there or in place of that. */
  let lost: Partial<Record<Method, "after" | "before">>;
  const spies: { mockRestore: () => void }[] = [];
  beforeEach(() => {
    lost = {};
    const losing = async function (this: Others, ...asked: Parameters<typeof ask>) {
      const when = lost[asked[2]];
      if (when === "before") throw new LostAnswer("Gone");
      const answer = await ask.apply(this, asked);
      if (when === "after") throw new LostAnswer("Gone");
      return answer;
    };
    spies.push(spyOn(Others.prototype, "ask").mockImplementation(losing as typeof ask));
    spies.push(spyOn(Bun, "sleep").mockImplementation(() => new Promise((resolve) => setImmediate(resolve))));
  });
  afterEach(() => {
    for (const spy of spies.splice(0)) spy.mockRestore();
  });

  test("a repeated transfer returns the original chat even after its receipt was lost", async () => {
    const { mini, atMac, to, there, atMini, sessionId, chatOf, cloneTo } = await twoWithChat();
    await cloneTo(atMini, "two", there);
    let repeated = false;
    const twice = async function (this: Others, ...asked: Parameters<typeof ask>) {
      const answer = await ask.apply(this, asked);
      if (asked[2] === "session/take") {
        const again = await ask.apply(this, asked);
        repeated = (again as { id: string }).id === (answer as { id: string }).id;
      }
      return answer;
    };
    spies.push(spyOn(Others.prototype, "ask").mockImplementation(twice as typeof ask));
    await atMac.ask("session/move", { sessionId, to, into: "beside" });
    expect(repeated).toBe(true);
    expect((await chatOf(mini)).sessions).toHaveLength(2);
  });

  test("it is there once, and archived here as if nothing had been", async () => {
    const { mac, mini, atMac, to, there, atMini, sessionId, chatOf, cloneTo } = await twoWithChat();
    await cloneTo(atMini, "two", there);
    lost = { "session/take": "after" };
    const moved = await atMac.ask("session/move", { sessionId, to, into: "beside" });
    expect((await chatOf(mini)).sessions).toHaveLength(2);
    expect((await chatOf(mini)).sessions.map(({ id }) => id)).toContain(moved.id);
    expect((await chatOf(mac)).sessions[0]!.archivedAt).toBeNumber();
  });

  test("it can be moved again when it never came", async () => {
    const { mac, mini, atMac, to, there, atMini, sessionId, chatOf, cloneTo } = await twoWithChat();
    await cloneTo(atMini, "two", there);
    lost = { "session/take": "before" };
    const move = () => atMac.ask("session/move", { sessionId, to, into: "beside" });
    await expect(move()).rejects.toThrow("before Mini had this chat");
    expect((await chatOf(mac)).sessions[0]!.archivedAt).toBeUndefined();
    lost = {};
    await move();
    expect((await chatOf(mini)).sessions).toHaveLength(2);
  });

  test("who moves it again later gets the one that is there, unless they went on here", async () => {
    const { mac, mini, atMac, to, there, here, atMini, sessionId, say, chatOf, cloneTo } = await twoWithChat();
    await cloneTo(atMini, "two", there);
    const move = (into: "beside" | "back" = "beside") => atMac.ask("session/move", { sessionId, to, into });
    lost = { "session/take": "after", "session/taken": "before" };
    await expect(move()).rejects.toThrow("may have arrived");
    lost = {};
    const moved = await move();
    expect((await chatOf(mini)).sessions).toHaveLength(2);
    expect((await chatOf(mac)).sessions[0]!.archivedAt).toBeNumber();

    // Once more, and this time the person goes on here before the other one can be asked.
    await atMac.ask("session/archive", { sessionId, archived: false });
    lost = { "session/take": "after", "session/taken": "before" };
    await expect(move("back")).rejects.toThrow("may have arrived");
    writeFileSync(join(here, "src", "one"), "mine");
    await say(atMac, sessionId);
    lost = {};
    atMac.forget();
    await atMini.ask("config/set", { name: "Studio" });
    const moved2 = await atMac.heard((one) =>
      "event" in one && one.event === "log" ? one.entries.find(({ type }) => type === "moved") : undefined,
    );
    expect(moved2).toMatchObject({ sessionId: moved.id, changed: true });
    expect((await chatOf(mac)).sessions[0]!.archivedAt).toBeUndefined();
    expect(await move("back")).toMatchObject({ id: moved.id });
    expect(readFileSync(join(moved.cwd, "one"), "utf8")).toBe("mine");
    expect((await chatOf(mini)).sessions).toHaveLength(2);
  });
});

test("a chat that did arrive is put away here once the other computer is back, and a message changed since makes it two", async () => {
  const { mac, mini, atMac, atMini, to, there, sessionId, say, chatOf, cloneTo } = await twoWithChat();
  await cloneTo(atMini, "two", there);
  const { ask } = Others.prototype;
  let isLost = true;
  const spy = spyOn(Others.prototype, "ask").mockImplementation(async function (this: Others, ...asked) {
    if (isLost && asked[2] === "session/taken") throw new LostAnswer("Gone");
    const answer = await ask.apply(this, asked);
    if (isLost && asked[2] === "session/take") throw new LostAnswer("Gone");
    return answer;
  } as typeof ask);
  const sleep = spyOn(Bun, "sleep").mockImplementation(() => new Promise((resolve) => setImmediate(resolve)));
  try {
    const back = async () => {
      isLost = false;
      await atMini.ask("config/set", { name: crypto.randomUUID() });
    };
    await expect(atMac.ask("session/move", { sessionId, to, into: "beside" })).rejects.toThrow("may have arrived");
    atMac.forget();
    await back();
    await atMac.heard((one) => ("session" in one && one.session.archivedAt !== undefined ? true : undefined));
    expect((await chatOf(mini)).sessions).toHaveLength(2);

    const second = await atMac.ask("session/create", {
      agent: "one",
      cwd: (await chatOf(mac)).sessions[0]!.cwd,
      config: {},
    });
    await say(atMac, second.id);
    isLost = true;
    const go = { sessionId: second.id, to, into: "beside" as const };
    await expect(atMac.ask("session/move", go)).rejects.toThrow("may have arrived");
    const [first] = (await atMac.ask("session/open", { sessionId: second.id, after: 0 })).events;
    atMac.forget();
    await atMac.ask("session/edit", {
      ...{ sessionId: second.id, seq: first!.seq, id: crypto.randomUUID() },
      prompt: [{ type: "text", text: "[]" }],
    });
    await atMac.heard((one) =>
      "event" in one && one.event === "log" && one.entries.some(({ type }) => type === "turn_end") ? true : undefined,
    );
    atMac.forget();
    await back();
    await atMac.heard((one) =>
      "event" in one && one.event === "log" && one.entries.some(({ type }) => type === "moved") ? true : undefined,
    );
    expect((await atMac.ask("session/places", { sessionId: second.id, to }))!.back).toBeUndefined();
  } finally {
    spy.mockRestore();
    sleep.mockRestore();
  }
});

test("a computer that went down while it gave a chat away starts again, and asks once the other one is there", async () => {
  const [home, cwd] = [folder(), folder()];
  writeFileSync(join(home, "agent.ts"), AGENT);
  const command = () => [process.execPath, join(home, "agent.ts")];
  const start = () => {
    const agents = new KnownAgents([{ id: "one", name: "One", command, signIn: "" }], folder());
    return computer({ agents, store: new SessionStore(home) });
  };
  const before = start();
  const at = page(before);
  await at.hello();
  const { id: sessionId } = await at.ask("session/create", { agent: "one", cwd, config: {} });
  await at.ask("session/prompt", { sessionId, id: "a", prompt: [{ type: "text", text: "[]" }] });
  await at.heard((one) => ("session" in one && one.session.endedAt !== undefined ? true : undefined));
  await before.stop();
  const file = join(home, "sessions", sessionId, "session.json");
  const leaving = { move: crypto.randomUUID(), seq: 2, head: "", tree: "", branch: "", to: "gone" };
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), leaving }));
  expect(await page(start()).hello()).toMatchObject({ sessions: [{ id: sessionId }] });
});

test("a chat stays in the list while something runs in its terminals, but goes on only at the other computer", async () => {
  const { mac, mini, atMac, atMini, to, here, there, sessionId, chatOf, cloneTo } = await twoWithChat();
  await cloneTo(atMini, "two", there);
  const tabId = await atMac.ask("bench/open", { sessionId, kind: "terminal" });
  const spy = spyOn(Terminals.prototype, "hasWork").mockResolvedValue(true);
  const now = async () => {
    const { archivedAt } = (await chatOf(mac)).sessions.find(({ id }) => id === sessionId)!;
    const { tabs } = (await atMac.ask("session/open", { sessionId, after: 0 })).state.bench;
    return { isArchived: archivedAt !== undefined, tabs: tabs.map(({ id }) => id) };
  };
  try {
    expect((await atMac.ask("session/places", { sessionId, to }))!.stays).toEqual(["what runs in its terminals"]);
    const { id } = await atMac.ask("session/move", { sessionId, to, into: "beside" });
    const press = () => atMac.ask("session/move_back", { sessionId });
    const back = () => atMini.ask("session/move_back", { sessionId: id });
    expect(await now()).toEqual({ isArchived: false, tabs: [tabId] });
    expect((await atMac.ask("folder/state", { path: here }))!.chat).toBeUndefined();
    // A second press gives it nothing to do again.
    const { length } = (await atMini.ask("session/open", { sessionId: id, after: 0 })).events;
    expect(await press()).toEqual({ is: "gone", chat: id });
    expect((await atMini.ask("session/open", { sessionId: id, after: 0 })).events).toHaveLength(length);
    expect((await chatOf(mini)).sessions).toHaveLength(2);

    expect(await back()).toEqual({ is: "gone", chat: sessionId });
    expect(await press()).toEqual({ is: "gone", chat: id });
    expect(await now()).toEqual({ isArchived: false, tabs: [tabId] });
    expect(await back()).toEqual({ is: "gone", chat: sessionId });
    spy.mockResolvedValue(false);
    expect(await press()).toEqual({ is: "gone", chat: id });
    expect(await now()).toEqual({ isArchived: true, tabs: [] });
  } finally {
    spy.mockRestore();
  }
});

test("a chat stays in the list when its folder has changed while it was on its way, and names what did not go", async () => {
  const { mac, atMac, atMini, to, here, there, sessionId, chatOf, cloneTo } = await twoWithChat();
  await cloneTo(atMini, "two", there);
  const other = folder();
  await atMac.ask("session/folders", { sessionId, folders: [other] });
  expect((await atMac.ask("session/places", { sessionId, to }))!.stays).toEqual([other]);
  const { ask } = Others.prototype;
  const spy = spyOn(Others.prototype, "ask").mockImplementation(async function (this: Others, ...asked) {
    if (asked[2] === "session/take") writeFileSync(join(here, "src", "one"), "late");
    return await ask.apply(this, asked);
  } as typeof ask);
  try {
    const moved = await atMac.ask("session/move", { sessionId, to, into: "beside" });
    expect(readFileSync(join(moved.cwd, "one"), "utf8")).toBe("one");
    const { events } = await atMini.ask("session/open", { sessionId: moved.id, after: 0 });
    expect(events.at(-1)).toMatchObject({ type: "branch", left: [other] });
  } finally {
    spy.mockRestore();
  }
  const { events } = await atMac.ask("session/open", { sessionId, after: 0 });
  expect(events.at(-1)).toMatchObject({ type: "moved", changed: true });
  expect((await chatOf(mac)).sessions[0]!.archivedAt).toBeUndefined();
});

test("a chat waits for another one that it gave work to, which would wake it here once more", async () => {
  const { atMac, atMini, to, there, here, sessionId, say, cloneTo } = await twoWithChat();
  await cloneTo(atMini, "two", there);
  const { id: helper } = await atMac.ask("session/create", { agent: "one", cwd: here, config: {} });
  await say(atMac, helper);
  const tell = async (id: string, ...call: unknown[]) => {
    await atMac.ask("session/open", { sessionId: id, after: 0 });
    atMac.forget();
    const prompt = [{ type: "text" as const, text: JSON.stringify([call]) }];
    await atMac.ask("session/prompt", { sessionId: id, id: crypto.randomUUID(), prompt });
    return await atMac.heard((one) =>
      "event" in one && one.event === "log" ? one.entries.find((entry) => entry.type === "permission") : undefined,
    );
  };
  // It waits for the person's yes, and so is at work.
  await tell(helper, "start_chat", { title: "Third", message: "look" });
  const { requestId } = await tell(sessionId, "send_to_chat", { chat: helper, message: "look", report: true });
  await atMac.ask("session/answer", { sessionId, requestId, answer: { kind: "option", optionId: "once" } });
  await atMac.heard((one) =>
    "event" in one && one.event === "log" ? one.entries.find(({ type }) => type === "turn_end") : undefined,
  );

  const go = { sessionId, to, into: "beside" as const };
  await expect(atMac.ask("session/move", go)).rejects.toThrow("gave work to");
  atMac.forget();
  await atMac.ask("session/move_when_done", go);
  await atMac.heard((one) => ("session" in one && one.session.move?.why?.includes("gave work to") ? true : undefined));
  await atMac.ask("session/remove", { sessionId: helper });
  await atMac.heard((one) =>
    "session" in one && one.session.id === sessionId && one.session.archivedAt !== undefined ? true : undefined,
  );
});

test("a chat goes once its agent is done, with its env files, and what it needs is installed there", async () => {
  const { mac, mini, atMac, atMini, to, here, there, sessionId, chatOf, cloneTo } = await twoWithChat();
  writeFileSync(join(here, ".gitignore"), ".env*\n");
  for (const name of [".env", ".env.local", "bun.lock"]) writeFileSync(join(here, name), name);
  const go = { sessionId, to, into: "beside" as const, env: [{ path: ".env", is: "new" as const }], install: true };
  await expect(atMac.ask("session/move_when_done", go)).rejects.toThrow("not found on Mini");
  await cloneTo(atMini, "two", there);
  expect(await atMac.ask("session/places", { sessionId, to })).toMatchObject({
    env: [".env", ".env.local"],
    installs: "bun install",
  });

  const isMoving = (is: boolean) =>
    atMac.heard((one) => ("session" in one && (one.session.move !== undefined) === is ? true : undefined));
  await atMac.ask("session/move_when_done", go);
  await isMoving(true);
  atMac.forget();
  await atMac.ask("session/stay", { sessionId });
  await isMoving(false);

  // It works still, and what is written to it meanwhile is done first.
  const { prompt } = { prompt: [{ type: "text" as const, text: '[["wait", {}]]' }] };
  void atMac.ask("session/prompt", { sessionId, id: crypto.randomUUID(), prompt });
  atMac.forget();
  await atMac.ask("session/move_when_done", go);
  await atMac.heard((one) =>
    "session" in one && one.session.id === sessionId && one.session.archivedAt !== undefined ? true : undefined,
  );
  const [old] = (await chatOf(mac)).sessions;
  expect(old).toMatchObject({ id: sessionId, status: "idle" });
  expect(old!.move).toBeUndefined();
  const taken = (await chatOf(mini)).sessions.find(({ cwd }) => cwd !== there)!;
  const { events, state } = await atMini.ask("session/open", { sessionId: taken.id, after: 0 });
  expect(events.filter(({ type }) => type === "prompt")).toHaveLength(2);
  expect(events.at(-1)).toMatchObject({ type: "branch", left: [".env.local"] });
  expect(readFileSync(join(taken.cwd, "..", ".env"), "utf8")).toBe(".env");
  expect(state.bench.tabs).toMatchObject([{ kind: "terminal" }]);
});

test.skipIf(process.platform === "win32")(
  "a moved chat's lock file stays as it came, unless somebody may have changed it while its packages were installed",
  async () => {
    const own = folder();
    const host = [process.execPath, join(import.meta.dir, "../main.ts"), "terminals"];
    const terminals = new TerminalClient(own, host);
    const { SHELL } = process.env;
    ends.unshift(() => {
      if (SHELL === undefined) delete process.env.SHELL;
      else process.env.SHELL = SHELL;
      void terminals.keep([]);
      terminals.close();
    });
    // Another version of the program, which writes the file in its own way, once it may.
    const program = "bun() { until [ -e ../go ]; do sleep 0.05; done; echo other > ../bun.lock; touch ../over; }";
    writeFileSync(join(own, "rc"), program);
    writeFileSync(join(own, "shell"), `#!/bin/sh\nexec /bin/bash --noprofile --rcfile ${join(own, "rc")} -i\n`, {
      mode: 0o755,
    });
    process.env.SHELL = join(own, "shell");
    const { atMac, atMini, to, here, there, sessionId, run, cloneTo } = await twoWithChat({ terminals });
    writeFileSync(join(here, "bun.lock"), "as it came");
    writeFileSync(join(here, "package.json"), "{}");
    run(here, "add", ".");
    run(here, "commit", "-qm", "Second");
    await cloneTo(atMini, "two", there);

    const lockAfter = async (meanwhile: (top: string, id: string) => unknown, expected: string) => {
      const { id, cwd } = await atMac.ask("session/move", { sessionId, to, into: "beside", install: true });
      const top = join(cwd, "..");
      await meanwhile(top, id);
      writeFileSync(join(top, "go"), "");
      while (!existsSync(join(top, "over"))) await Bun.sleep(20);
      const lock = () => readFileSync(join(top, "bun.lock"), "utf8").trim();
      // Longer than it takes to see that the terminal is done.
      for (let ms = 0; ms < (expected === "other" ? 1500 : 10_000) && lock() !== "as it came"; ms += 50)
        await Bun.sleep(50);
      expect(lock()).toBe(expected);
      for (const name of ["go", "over"]) rmSync(join(top, name));
      while ((await atMini.ask("session/move_back", { sessionId: id, install: false })).is !== "gone")
        await Bun.sleep(50);
    };
    const steps = (kind: string) => async (_: string, id: string) => {
      const prompt = [{ type: "text" as const, text: JSON.stringify([["step", { kind }]]) }];
      await atMini.ask("session/prompt", { sessionId: id, id: crypto.randomUUID(), prompt });
      const isDone = async () =>
        (await atMini.ask("session/open", { sessionId: id, after: 0 })).events.at(-1)?.type === "turn_end";
      while (!(await isDone())) await Bun.sleep(20);
    };
    await lockAfter(steps("read"), "as it came");
    await lockAfter(steps("execute"), "other");
  },
  30_000,
);

test("a chat goes back and forth ten times by one press each, and leaves nothing more behind", async () => {
  const { mac, mini, atMac, atMini, to, here, there, sessionId, say, chatOf, cloneTo } = await twoWithChat();
  await cloneTo(atMini, "two", there);
  const first = await atMac.ask("session/move", { sessionId, to, into: "beside" });
  const kept = () => {
    const out = (...args: string[]) => Bun.spawnSync(["git", ...args], { cwd: here }).stdout.toString();
    const outThere = (...args: string[]) => Bun.spawnSync(["git", ...args], { cwd: there }).stdout.toString();
    return [out, outThere].map((git) => ({
      refs: git("for-each-ref", "--format=%(refname)").split("\n").length,
      folders: git("worktree", "list").split("\n").length,
    }));
  };
  const before = kept();
  const [alsoMini, alsoMac] = [page(mini), page(mac)];
  await Promise.all([alsoMini.hello(), alsoMac.hello()]);
  const sides = [
    { at: atMini, also: alsoMini, id: first.id, cwd: first.cwd },
    { at: atMac, also: alsoMac, id: sessionId, cwd: join(here, "src") },
  ];
  for (let i = 0; i < 10; i++) {
    const [{ at, also, id, cwd }, other] = [sides[i % 2]!, sides[(i + 1) % 2]!];
    writeFileSync(join(cwd, "new"), `${i}`);
    if (i < 4) await say(at, id);
    // The second press of an impatient finger, and one on a page that has not heard of it yet.
    const press = (by: typeof at) => by.ask("session/move_back", { sessionId: id, install: true });
    const answers = [...(await Promise.all([press(at), press(also)])), await press(at)];
    expect(answers).toEqual(Array(3).fill({ is: "gone", chat: other.id }));
    expect(readFileSync(join(other.cwd, "new"), "utf8")).toBe(`${i}`);
  }
  expect(kept()).toEqual(before);
  const [atEnd, atOther] = [(await chatOf(mini)).sessions, (await chatOf(mac)).sessions];
  expect(atEnd).toHaveLength(2);
  expect(atEnd.find(({ id }) => id === first.id)).toMatchObject({ agent: "two", wasOn: (await chatOf(mac)).device });
  expect(atOther).toMatchObject([{ id: sessionId, agent: "one", wasOn: to }]);
});

test("a chat stays, and says why, when the person has something to answer before it goes back, and only once", async () => {
  const { atMac, atMini, to, here, there, sessionId, run, cloneTo } = await twoWithChat();
  writeFileSync(join(here, ".gitignore"), ".env*\n");
  writeFileSync(join(here, "package-lock.json"), "1");
  run(here, "add", ".");
  run(here, "commit", "-qm", "Second");
  writeFileSync(join(here, ".env"), "KEY=1");
  await cloneTo(atMini, "two", there);
  const env = [{ path: ".env", is: "new" as const }];
  const first = await atMac.ask("session/move", { sessionId, to, into: "beside", env });
  const top = join(first.cwd, "..");
  const mac = first.wasOn!;
  const back = (install = false) => atMini.ask("session/move_back", { sessionId: first.id, install });
  const again = () => atMac.ask("session/move_back", { sessionId });
  const leftAt = async (at: typeof atMac, id: string) => {
    const last = (await at.ask("session/open", { sessionId: id, after: 0 })).events.at(-1);
    return last?.type === "branch" ? last.left : undefined;
  };

  writeFileSync(join(top, ".env"), "KEY=2");
  expect(await back()).toEqual({ is: "asks" });
  const asked = (await atMini.ask("session/places", { sessionId: first.id, to: mac }))!;
  expect(asked.asks).toEqual([".env has changed here, and not on Mac."]);
  expect(asked.back).toMatchObject({ agent: "one", env: [{ path: ".env", is: "changed" }] });
  expect(asked.back!.installs).toBeUndefined();
  expect(JSON.stringify(asked)).not.toContain("KEY");

  // Without it: that is said there, and does not ask again.
  await atMini.ask("session/move", { sessionId: first.id, to: mac, into: "back" });
  expect(readFileSync(join(here, ".env"), "utf8")).toBe("KEY=1");
  expect(await leftAt(atMac, sessionId)).toEqual(["the changes in .env"]);
  expect(await again()).toMatchObject({ is: "gone" });
  expect(await back()).toMatchObject({ is: "gone" });
  expect(await leftAt(atMac, sessionId)).toEqual(["the changes in .env"]);
  expect(await again()).toMatchObject({ is: "gone" });

  // With it, but not once it has changed on the other side too.
  writeFileSync(join(top, ".env"), "KEY=3");
  expect(await back()).toEqual({ is: "asks" });
  writeFileSync(join(here, ".env"), "KEY=mine");
  const bring = (is: "changed" | "both") =>
    atMini.ask("session/move", { sessionId: first.id, to: mac, into: "back", env: [{ path: ".env", is }] });
  await expect(bring("changed")).rejects.toThrow("since you chose");
  expect(readFileSync(join(here, ".env"), "utf8")).toBe("KEY=mine");
  await bring("both");
  expect(readFileSync(join(here, ".env"), "utf8")).toBe("KEY=3");
  expect(await leftAt(atMac, sessionId)).toBeUndefined();
  expect((await atMac.ask("session/open", { sessionId, after: 0 })).state.bench.tabs).toEqual([]);

  // Another lock file has its packages installed, the same one has not.
  expect(await again()).toMatchObject({ is: "gone" });
  writeFileSync(join(top, "package-lock.json"), "2");
  expect((await atMini.ask("session/places", { sessionId: first.id, to: mac }))!.back!.installs).toBe("npm install");
  expect(await back(true)).toMatchObject({ is: "gone" });
  expect((await atMac.ask("session/open", { sessionId, after: 0 })).state.bench.tabs).toMatchObject([
    { kind: "terminal" },
  ]);

  // Once that is over it goes, and one terminal is enough for the next time too.
  while ((await again()).is !== "gone") await Bun.sleep(20);
  writeFileSync(join(top, "package-lock.json"), "3");
  expect(await back(true)).toMatchObject({ is: "gone" });
  const tabs = async () => (await atMac.ask("session/open", { sessionId, after: 0 })).state.bench.tabs;
  while ((await tabs()).length > 1) await Bun.sleep(20);

  // What was never named before is.
  const other = folder();
  await atMac.ask("session/folders", { sessionId, folders: [other] });
  expect(await again()).toEqual({ is: "asks" });
  expect((await atMac.ask("session/places", { sessionId, to }))!.asks.join()).toContain(other);
});

test("a chat that is at work goes back by itself once it is done, unless there is something to ask by then", async () => {
  const { atMac, atMini, to, there, sessionId, cloneTo } = await twoWithChat();
  await cloneTo(atMini, "two", there);
  const { id } = await atMac.ask("session/move", { sessionId, to, into: "beside" });
  const prompt = [{ type: "text" as const, text: '[["wait", {}]]' }];
  const work = async (at: typeof atMac, sessionId: string) => {
    void at.ask("session/prompt", { sessionId, id: crypto.randomUUID(), prompt });
    await at.heard((one) => ("session" in one && one.session.status !== "idle" ? true : undefined));
    at.forget();
  };
  await work(atMini, id);
  expect(await atMini.ask("session/move_back", { sessionId: id })).toEqual({ is: "waits" });
  expect(await atMini.ask("session/move_back", { sessionId: id })).toEqual({ is: "waits" });
  await atMini.heard((one) => ("session" in one && one.session.archivedAt !== undefined ? true : undefined));

  await work(atMac, sessionId);
  expect(await atMac.ask("session/move_back", { sessionId })).toEqual({ is: "waits" });
  await atMac.ask("session/folders", { sessionId, folders: [folder()] });
  const failed = await atMac.heard((one) =>
    "session" in one && one.session.move?.failed ? one.session.move : undefined,
  );
  expect(failed.why).toContain("did not stay behind the last time");
});

describe("a chat that nobody looks at, and that its agent has open in a terminal", () => {
  test("goes once that is done, with what was said there", async () => {
    const { mac, mini, atMac, atMini, to, there, sessionId, terminal, read, chatOf, cloneTo } = await twoWithChat();
    await cloneTo(atMini, "two", there);
    await atMac.ask("session/leave", { sessionId });
    terminal.now = { changedAt: Date.now() + 60_000, isOpen: true, works: true };
    const go = { sessionId, to, into: "beside" as const };
    await expect(atMac.ask("session/move", go)).rejects.toThrow("at work in this chat in a terminal");
    expect(await atMac.ask("session/places", { sessionId, to })).toMatchObject({ elsewhere: "works" });

    atMac.forget();
    await atMac.ask("session/move_when_done", go);
    await atMac.heard((one) => ("session" in one && one.session.move?.why?.includes("terminal") ? true : undefined));
    terminal.now = { ...terminal.now, changedAt: Date.now() + 70_000, asks: true };
    await atMac.heard((one) =>
      "session" in one && one.session.move?.why?.includes("waits for you") ? true : undefined,
    );
    expect((await chatOf(mac)).sessions[0]!.archivedAt).toBeUndefined();
    expect(read.times()).toBe(0);

    terminal.now = { changedAt: Date.now() + 80_000, isOpen: true, works: false };
    await atMac.heard((one) => ("session" in one && one.session.archivedAt !== undefined ? true : undefined));
    const taken = (await chatOf(mini)).sessions.find(({ cwd }) => cwd !== there)!;
    const { events } = await atMini.ask("session/open", { sessionId: taken.id, after: 0 });
    expect(JSON.stringify(events).split("And the footer")).toHaveLength(2);
    expect(read.times()).toBe(1);
  });

  test("is tried again by itself when more was said there while it was packed", async () => {
    const { mac, mini, atMac, atMini, to, there, sessionId, terminal, chatOf, cloneTo } = await twoWithChat();
    await cloneTo(atMini, "two", there);
    await atMac.ask("session/leave", { sessionId });
    const { ask } = Others.prototype;
    let looks = 0;
    const spy = spyOn(Others.prototype, "ask").mockImplementation(async function (this: Others, ...asked) {
      // The first is for the plan, the second for the move.
      if (asked[2] === "session/find_copy" && ++looks === 2)
        terminal.now = { changedAt: Date.now() + 60_000, isOpen: true, works: false };
      return await ask.apply(this, asked);
    } as typeof ask);
    try {
      await atMac.ask("session/move_when_done", { sessionId, to, into: "beside" });
      await atMac.heard((one) => ("session" in one && one.session.archivedAt !== undefined ? true : undefined));
      expect(looks).toBe(3);
      expect((await chatOf(mac)).sessions[0]!.move).toBeUndefined();
      expect((await chatOf(mini)).sessions).toHaveLength(2);
    } finally {
      spy.mockRestore();
    }
  });

  test("goes also when that cannot be read, and says so, and does not go back over it", async () => {
    const { mac, atMac, atMini, to, there, sessionId, terminal, read, chatOf, cloneTo } = await twoWithChat();
    await cloneTo(atMini, "two", there);
    await atMac.ask("session/leave", { sessionId });
    read.fails();
    terminal.now = { changedAt: Date.now() + 60_000, isOpen: true, works: false };
    const moved = await atMac.ask("session/move", { sessionId, to, into: "beside" });
    const { events } = await atMini.ask("session/open", { sessionId: moved.id, after: 0 });
    expect(events.at(-1)).toMatchObject({ type: "branch", left: ["what was said in a terminal"] });

    const toMac = (await chatOf(mac)).device!;
    await atMini.others((all) => all.some((one) => one.id === toMac && one.online));
    const go = { sessionId: moved.id, to: toMac };
    expect((await atMini.ask("session/places", go))!.back).toMatchObject({ taken: "unread" });
    expect((await atMini.ask("session/move", { ...go, into: "beside" })).id).not.toBe(sessionId);
  });

  test("is not written over by one that comes back", async () => {
    const { atMac, atMini, mac, to, here, there, sessionId, terminal, chatOf, cloneTo } = await twoWithChat();
    await cloneTo(atMini, "two", there);
    const moved = await atMac.ask("session/move", { sessionId, to, into: "beside" });
    await atMac.ask("session/leave", { sessionId });
    writeFileSync(join(moved.cwd, "one"), "two");
    const toMac = (await chatOf(mac)).device!;
    await atMini.others((all) => all.some((one) => one.id === toMac && one.online));
    const places = () => atMini.ask("session/places", { sessionId: moved.id, to: toMac });
    expect((await places())!.back?.taken).toBeUndefined();
    terminal.now = { changedAt: Date.now() + 60_000, isOpen: true, works: true };
    expect((await places())!.back).toMatchObject({ taken: "work" });
    terminal.now = { ...terminal.now, works: false };
    expect((await places())!.back).toMatchObject({ taken: "chat" });
    const back = atMini.ask("session/move", { sessionId: moved.id, to: toMac, into: "back" });
    await expect(back).rejects.toThrow("has gone on there");
    expect(readFileSync(join(here, "src", "one"), "utf8")).toBe("one");
  });
});

test("a chat that went over two computers finds back to the first, and from there to each of them", async () => {
  const { mac, atMac, atMini, to, here, there, sessionId, agents, run, say, chatOf, cloneTo } = await twoWithChat();
  await cloneTo(atMini, "two", there);
  const air = computer({ agents: agents("three", "Three") });
  const atAir = page(air);
  await atAir.hello();
  await atAir.ask("config/set", { name: "Air" });
  await atAir.ask("account/join", await atMac.ask("account/login_code", {}));
  await cloneTo(atAir, "three", join(realpathSync(folder()), "deck"));
  const idOf = async (node: typeof mac) => (await chatOf(node)).device!;
  const [toMac, toAir] = [await idOf(mac), await idOf(air)];
  const sees = (at: typeof atMac, id: string) => at.others((all) => all.some((one) => one.id === id && one.online));
  await Promise.all([sees(atMini, toAir), sees(atMac, toAir), sees(atAir, toMac), sees(atAir, to)]);

  const atTwo = await atMac.ask("session/move", { sessionId, to, into: "beside" });
  await say(atMini, atTwo.id);
  writeFileSync(join(atTwo.cwd, "one"), "two");
  run(atTwo.cwd, "commit", "-qam", "Second");
  const atThree = await atMini.ask("session/move", { sessionId: atTwo.id, to: toAir, into: "beside" });
  await say(atAir, atThree.id);
  writeFileSync(join(atThree.cwd, "one"), "three");

  // What was said at both came along, once.
  const back = await atAir.ask("session/move", { sessionId: atThree.id, to: toMac, into: "back" });
  expect(back).toMatchObject({ id: sessionId, cwd: join(here, "src") });
  expect(readFileSync(join(here, "src", "one"), "utf8")).toBe("three");
  const promptsOf = async (at: typeof atMac, id: string) =>
    (await at.ask("session/open", { sessionId: id, after: 0 })).events.filter(({ type }) => type === "prompt").length;
  expect(await promptsOf(atMac, sessionId)).toBe(3);

  // The Mini has heard nothing of the last two, and gets just these.
  await say(atMac, sessionId);
  writeFileSync(join(here, "src", "one"), "four");
  const again = await atMac.ask("session/move", { sessionId, to, into: "back" });
  expect(again).toMatchObject({ id: atTwo.id, cwd: atTwo.cwd });
  expect(readFileSync(join(atTwo.cwd, "one"), "utf8")).toBe("four");
  expect(await promptsOf(atMini, atTwo.id)).toBe(4);
  const last = await atMini.ask("session/move", { sessionId: atTwo.id, to: toAir, into: "back" });
  expect(last).toMatchObject({ id: atThree.id });
  expect(await promptsOf(atAir, atThree.id)).toBe(4);
  expect(readFileSync(join(atThree.cwd, "one"), "utf8")).toBe("four");

  // Who goes on in one that was left has two chats from then on, also for a computer it was not given to.
  await atMac.ask("session/archive", { sessionId, archived: false });
  await say(atMac, sessionId);
  expect(await atAir.ask("session/places", { sessionId: atThree.id, to: toMac })).toMatchObject({
    back: { chat: sessionId, taken: "chat" },
  });
});

test("a page at localhost of another computer is brought to the browser here, until that server ends", async () => {
  const mini = computer();
  const mac = computer();
  const [atMac, atMini] = [page(mac), page(mini)];
  await Promise.all([atMac.hello(), atMini.hello()]);
  await atMac.ask("account/sign_up", { email: "ada@example.com", password: "correct horse battery" });
  await atMini.ask("config/set", { name: "Shop" });
  await atMini.ask("account/join", await atMac.ask("account/login_code", {}));
  const isIt = ({ name, online }: Computer) => name === "Shop" && online;
  const { id } = (await atMac.others((all) => all.some(isIt))).find(isIt)!;

  const app = Bun.serve({
    ...{ hostname: "127.0.0.1", port: 0 },
    fetch: (request, server) =>
      server.upgrade(request) ? undefined : new Response(`page ${new URL(request.url).pathname}`),
    websocket: { message: (socket, said) => void socket.send(`heard ${String(said)}`) },
  });
  ends.push(() => app.stop(true));
  const bring = (port: number, by = atMac) =>
    by.ask("localhost/open", { computer: id, url: `http://localhost:${port}/shop`, sessionId: "s" });
  const { url } = await bring(app.port!);
  expect(await (await fetch(url)).text()).toBe("page /shop");
  const socket = new WebSocket(url.replace("http", "ws"));
  socket.onopen = () => socket.send("a change");
  expect(await new Promise((resolve) => (socket.onmessage = ({ data }) => resolve(data)))).toBe("heard a change");
  socket.close();
  expect(
    await atMac.heard((one) => ("event" in one && one.event === "localhosts" ? one.localhosts : undefined)),
  ).toEqual([{ id: `${id} ${app.port}`, computer: id, sessionId: "s", url }]);

  // Veynode there would take what comes for a page on that computer itself.
  await expect(bring(mini.port!)).rejects.toThrow("Veynode itself");
  // A page that this computer brought sits elsewhere, and none but a node may ask for the other half.
  const brought = page(mini, (await atMac.ask("account/read", {}))!.here);
  await brought.hello();
  await expect(bring(app.port!, brought)).rejects.toThrow("Only Veynode");
  await expect(atMini.ask("localhost/give", { port: app.port! })).rejects.toThrow("another computer");

  atMac.forget();
  await atMac.ask("localhost/close", { id: `${id} ${app.port}` });
  expect(
    await atMac.heard((one) => ("event" in one && one.event === "localhosts" ? one.localhosts : undefined)),
  ).toEqual([]);
  await expect(fetch(url)).rejects.toThrow();
});

test("a computer that is only controlled is used by the others, and uses and hears of none of them", async () => {
  const [mac, mini] = [computer(), computer()];
  const [atMac, atMini] = [page(mac), page(mini)];
  await Promise.all([atMac.hello(), atMini.hello()]);
  await atMini.ask("config/set", { name: "Mini" });
  await atMac.ask("account/sign_up", { email: "joan@example.com", password: "correct horse battery" });
  await atMini.ask("account/join", await atMac.ask("account/controlled_code", {}));

  const [there] = await atMac.others(([one]) => one?.name === "Mini" && one.online);
  expect(await page(mac, there!.id).hello()).toMatchObject({ config: { name: "Mini" } });
  const { here } = (await atMac.ask("account/read", {}))!;
  expect(await page(mini, here).closed).toBe(1013);
  expect(await atMini.others(() => true)).toEqual([]);

  await atMini.ask("account/sign_out", {});
  await atMac.others((all) => all.length === 0);
});

test("a computer gets files from another one by itself, and a tab reads only what the person chose there", async () => {
  const [mac, mini] = [computer(), computer()];
  const [atMac, atMini] = [page(mac), page(mini)];
  await Promise.all([atMac.hello(), atMini.hello()]);
  await atMac.ask("account/sign_up", { email: "files@example.com", password: "correct horse battery" });
  const { code } = await atMac.ask("account/login_code", {});
  await atMini.ask("account/join", { code });
  const [one] = await atMac.others(([one]) => one?.online === true);
  const [from, to] = [folder(), folder()];
  const text = "tide\n".repeat(500_000);
  writeFileSync(join(from, "log.txt"), text);

  const far = page(mac, one!.id);
  const hello = await far.hello();
  const { entries } = (await far.ask("disk/list", { path: from }))!;
  expect(entries.map(({ name }) => name)).toEqual(["log.txt"]);

  const path = join(from, "log.txt");
  expect(await atMac.ask("disk/copy", { id: "1", from: one!.id, paths: [path], to: { folder: to } })).toEqual({
    same: [],
  });
  const over = await atMac.heard((message) => {
    if (!("event" in message) || message.event !== "copies") return undefined;
    return message.copies.find(({ is }) => is !== "going" && is !== "waiting");
  });
  expect(over).toMatchObject({ is: "done", made: [join(to, "log.txt")] });
  expect(await Bun.file(join(to, "log.txt")).text()).toBe(text);

  // Through this computer, the bytes of a piece are there when its answer is.
  const { items } = await far.ask("disk/walk", { paths: [path] });
  await far.ask("disk/piece", { path, version: items[0]!.version, from: 5, bytes: 5, channel: 9 });
  expect(far.bytes.map((frame) => new TextDecoder().decode(readFrame(new Uint8Array(frame)).payload))).toEqual([
    "tide\n",
  ]);

  if (!("event" in hello) || hello.event !== "hello") throw new Error("No hello");
  const { id: sessionId } = hello.global!.session;
  await expect(far.ask("file/read", { sessionId, path })).rejects.toThrow("outside");
  await far.ask("bench/open", { sessionId, kind: "file", path, chosen: true });
  expect(await far.ask("file/read", { sessionId, path })).toMatchObject({ kind: "text" });
});

test("an agent runs a command on another computer, copies a file there and gives work to a chat there, each after a yes", async () => {
  const [home, own, from, to] = [folder(), folder(), realpathSync(folder()), realpathSync(folder())];
  // Words that are no calls are another agent's, and it answers them.
  const told = `JSON.parse((prompt.find(({ text }) => text.startsWith("[")) ?? { text: '[["step",{}]]' }).text)`;
  const answers = AGENT.replace("JSON.parse(prompt.at(-1).text)", told).replace(
    "return { stopReason };",
    `if (!prompt[0].text.startsWith("[")) await client.notify(methods.client.session.update, { sessionId, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Answer to: " + prompt[0].text } } });
    return { stopReason };`,
  );
  writeFileSync(join(home, "agent.ts"), answers);
  writeFileSync(join(from, "notes.txt"), "tide");
  // A shell that a test before this one has put there takes no command.
  const { SHELL } = process.env;
  process.env.SHELL = "/bin/sh";
  ends.push(() => (SHELL === undefined ? delete process.env.SHELL : (process.env.SHELL = SHELL)));
  const command = () => [process.execPath, join(home, "agent.ts")];
  const agents = () => new KnownAgents([{ id: "fake", name: "Fake", command, signIn: "" }], folder());
  const terminals = new TerminalClient(own, [process.execPath, join(import.meta.dir, "../main.ts"), "terminals"]);
  ends.push(async () => {
    await terminals.keep([]);
    terminals.close();
  });
  const mac = computer({ agents: agents() });
  const mini = computer({ agents: agents(), terminals });
  const [atMac, atMini] = [page(mac), page(mini)];
  await Promise.all([atMac.hello(), atMini.hello()]);
  await atMini.ask("config/set", { name: "Mini" });
  await atMac.ask("config/set", { name: "Mac" });
  await atMac.ask("account/sign_up", { email: "joy@example.com", password: "correct horse battery" });
  await atMini.ask("account/join", await atMac.ask("account/login_code", {}));
  await atMac.others(([one]) => one?.name === "Mini" && one.online);

  const { id: sessionId } = await atMac.ask("session/create", { agent: "fake", cwd: from, config: {} });
  await atMac.ask("session/open", { sessionId, after: 0 });
  /** Says yes to each question until something has this. */
  const asked: string[] = [];
  const answered = new Set<string>();
  const until = async (words: string) => {
    for (;;) {
      const one = await atMac.heard((message) => {
        if (!("event" in message) || message.event !== "log") return undefined;
        for (const entry of message.entries) {
          if (entry.type === "permission" && !answered.has(entry.requestId)) return entry;
          if (entry.type !== "permission" && JSON.stringify(entry).includes(words)) return true;
        }
        return undefined;
      });
      if (one === true) return;
      answered.add(one.requestId);
      asked.push(one.toolCall.title ?? "");
      await atMac.ask("session/answer", {
        ...{ sessionId, requestId: one.requestId },
        answer: { kind: "option", optionId: "once" },
      });
    }
  };
  const tell = async (...calls: unknown[]) => {
    atMac.forget();
    const prompt = [{ type: "text" as const, text: JSON.stringify(calls) }];
    await atMac.ask("session/prompt", { sessionId, id: crypto.randomUUID(), prompt });
  };

  await tell(["run_in_terminal", { computer: "Mini", folder: to, command: "pwd; exit 3" }]);
  await until("exit code 3");
  await tell(["copy_files", { paths: ["notes.txt"], to: "Mini", folder: to }]);
  await until("turn_end");
  expect(await Bun.file(join(to, "notes.txt")).text()).toBe("tide");
  await tell(["start_chat", { computer: "Mini", folder: to, title: "Far", message: "Look at the notes" }]);
  // By itself, when it is done there.
  await until("Answer to: Look at the notes");
  expect(asked).toEqual([
    "Let agents run commands on Mini",
    "Run a command on Mini",
    expect.stringContaining("Mini") as string,
    "Start a chat with Fake on Mini",
  ]);
  const { sessions } = (await page(mini).hello()) as Extract<NodeMessage, { event: "hello" }>;
  expect(sessions.find(({ title }) => title === "Far")).toMatchObject({ cwd: to, startedBy: sessionId });

  // Closed again, nothing more is done there, and the chat hears why.
  await atMini.ask("config/set", { remoteCommands: false });
  await tell(["run_in_terminal", { computer: "Mini", command: "pwd" }]);
  const { requestId } = await atMac.heard((one) =>
    "event" in one && one.event === "log" ? one.entries.find((entry) => entry.type === "permission") : undefined,
  );
  answered.add(requestId);
  await atMac.ask("session/answer", { sessionId, requestId, answer: { kind: "option", optionId: "no" } });
  await until("did not allow");
});
