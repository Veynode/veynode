import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import { defaultConfig } from "@veynode/protocol";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { McpConfigStore } from "./config";
import { McpServer } from "./server";
import { McpServers } from "./servers";

/** It leaves one request without an answer, and writes down which process got it. */
const SILENT = `
const [, , unanswered, asked] = process.argv;
require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method } = JSON.parse(line);
  if (method === unanswered) return require("node:fs").writeFileSync(asked, String(process.pid));
  console.log(JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } }));
});
`;

/** It has one tool, which takes its time. */
const SLOW = `
const say = (id, result) => console.log(JSON.stringify({ jsonrpc: "2.0", id, result }));
require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (method === "initialize")
    return say(id, { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "slow", version: "1" } });
  if (method === "tools/call") return setTimeout(() => say(id, { content: [{ type: "text", text: String(process.pid) }] }), 100);
  if (id !== undefined) console.log(JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } }));
});
`;

/** Its Apps say where the person can open them. */
const APPS = `
const page = (type) => ({ ui: { resourceUri: "ui://apps/page", entrypoints: [{ type }] } });
const tool = (name, more) => ({ name, title: name.toUpperCase(), inputSchema: { type: "object" }, ...more });
const tools = [tool("board", { _meta: page("global") }), tool("beside", { _meta: page("thread") }), tool("send")];
const answer = {
  initialize: ({ protocolVersion }) => ({ protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "apps", version: "1", icons: [{ src: "data:image/png;base64,aWNvbg==" }] } }),
  "tools/list": () => ({ tools }),
};
require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) return;
  const reply = answer[method] ? { result: answer[method](params ?? {}) } : { error: { code: -32601, message: "Method not found" } };
  console.log(JSON.stringify({ jsonrpc: "2.0", id, ...reply }));
});
`;

/**
 * It speaks the revision that a file names, and ends when it is asked something of the other. It counts its processes.
 * With "none" it says nothing, and leaves behind a process that holds its output open.
 */
const EITHER = `
const { appendFileSync, readFileSync, writeFileSync } = require("node:fs");
const [, , speaks, starts] = process.argv;
appendFileSync(starts, ".");
const said = readFileSync(speaks, "utf8");
const isNew = said === "new";
if (said === "none") {
  const stdio = ["ignore", "inherit", "ignore"];
  const { pid } = require("node:child_process").spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio });
  writeFileSync(starts, String(pid));
}
const about = { capabilities: { tools: {} }, serverInfo: { name: "either", version: "1" } };
const fresh = { resultType: "complete", ttlMs: 0, cacheScope: "private" };
const answer = isNew
  ? {
      "server/discover": () => ({ ...about, ...fresh, supportedVersions: ["2026-07-28"] }),
      "tools/list": () => ({ ...fresh, tools: [{ name: "new", inputSchema: { type: "object" } }] }),
    }
  : {
      initialize: ({ protocolVersion }) => ({ ...about, protocolVersion }),
      "tools/list": () => ({ tools: [{ name: "old", inputSchema: { type: "object" } }] }),
    };
require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined || said === "none") return;
  if (!answer[method]) process.exit(1);
  console.log(JSON.stringify({ jsonrpc: "2.0", id, result: answer[method](params) }));
});
`;

let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "veynode-server-"));
  writeFileSync(join(home, "silent.cjs"), SILENT);
  writeFileSync(join(home, "slow.cjs"), SLOW);
  writeFileSync(join(home, "apps.cjs"), APPS);
  writeFileSync(join(home, "either.cjs"), EITHER);
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

// The first goes to a process of its own, which only finds out what the server speaks.
test.each(["server/discover", "initialize"])("a server that never answers %s can be ended at once", async (method) => {
  const asked = join(home, "asked");
  const command = [process.execPath, join(home, "silent.cjs"), method, asked].map((word) => `"${word}"`).join(" ");
  const server = new McpServer("silent", { command, env: {} }, () => undefined);
  const connecting = server.client().then(
    () => "connected",
    () => "ended",
  );
  const pid = () => (existsSync(asked) ? Number(readFileSync(asked, "utf8")) : 0);
  while (!pid()) await Bun.sleep(5);

  await server.close();
  expect(await connecting).toBe("ended");
  expect(server.info.status).toBe("off");
  expect(() => process.kill(pid(), 0)).toThrow();
});

test("a server that may rest ends when nothing is asked of it, not in the middle of a call, and starts again", async () => {
  const command = `"${process.execPath}" "${join(home, "slow.cjs")}"`;
  const server = new McpServer("slow", { command, env: {} }, () => undefined, { idleMs: 20 });
  const pid = async () => {
    const [said] = (await server.call("tool", {})).content;
    return said?.type === "text" ? Number(said.text) : 0;
  };
  // Shorter than the call takes, which is done all the same.
  const first = await pid();
  while (server.info.status !== "off") await Bun.sleep(5);
  const second = await pid();
  expect(second).not.toBe(first);
  // An agent has used it, and it may keep something for that one.
  const agent = {};
  server.hold(agent);
  // The first one's rest: as long as this one would have had.
  const other = new McpServer("other", { command, env: {} }, () => undefined, { idleMs: 20 });
  await other.call("tool", {});
  while (other.info.status !== "off") await Bun.sleep(5);
  expect(await pid()).toBe(second);
  // Nor while a page says that one of its Apps is on the screen.
  await other.call("tool", {});
  server.letGo(agent);
  while (other.info.status !== "off") {
    server.stay();
    await Bun.sleep(5);
  }
  expect(await pid()).toBe(second);
  while (server.info.status !== "off") await Bun.sleep(5);
  await server.close();
});

test("one that has rested is started once and not twice, also when it speaks something else by then", async () => {
  const [speaks, starts] = [join(home, "speaks"), join(home, "starts")];
  const command = [process.execPath, join(home, "either.cjs"), speaks, starts].map((word) => `"${word}"`).join(" ");
  const server = new McpServer("either", { command, env: {} }, () => undefined, { idleMs: 1 });
  /** Its tool, and how many processes it took. */
  const ask = async (now: "old" | "new") => {
    writeFileSync(speaks, now);
    writeFileSync(starts, "");
    const [tool] = await server.tools();
    while (server.info.status !== "off") await Bun.sleep(5);
    return [tool?.name, readFileSync(starts, "utf8").length];
  };
  expect(await ask("old")).toEqual(["old", 2]);
  expect(await ask("old")).toEqual(["old", 1]);
  // One fails, then as at first.
  expect(await ask("new")).toEqual(["new", 3]);
  expect(await ask("new")).toEqual(["new", 1]);
  // Somebody has started it anew: it may have been changed.
  await server.rest();
  expect(await ask("new")).toEqual(["new", 2]);
  await server.close();
});

test("one that hangs when it starts again can be ended, also when a process of its own lives on", async () => {
  const [speaks, held] = [join(home, "speaks"), join(home, "held")];
  const command = [process.execPath, join(home, "either.cjs"), speaks, held].map((word) => `"${word}"`).join(" ");
  const server = new McpServer("either", { command, env: {} }, () => undefined, { idleMs: 1 });
  writeFileSync(speaks, "new");
  await server.tools();
  while (server.info.status !== "off") await Bun.sleep(5);

  writeFileSync(speaks, "none");
  writeFileSync(held, "");
  const asking = server.tools().then(
    () => "answered",
    () => "ended",
  );
  const pid = () => Number(readFileSync(held, "utf8").replaceAll(".", ""));
  while (!pid()) await Bun.sleep(5);
  jest.useFakeTimers();
  try {
    let isClosed = false;
    void server.close().then(() => (isClosed = true));
    // The SDK gives it 4 s to end, and an answer 60 s to come.
    for (let s = 0; s < 10 && !isClosed; s++) {
      jest.advanceTimersByTime(1000);
      // Without a timer: what is done at once by then is done.
      for (let i = 0; i < 20; i++) await Bun.file(held).text();
    }
    expect(isClosed).toBe(true);
    expect(await asking).toBe("ended");
  } finally {
    jest.useRealTimers();
    process.kill(pid());
  }
});

test("it says which of its Apps the person can open by themselves, and which without a chat", async () => {
  const command = `"${process.execPath}" "${join(home, "apps.cjs")}"`;
  const server = new McpServer("apps", { command, env: {} }, () => {});
  await server.tools();
  expect(server.info.entries).toEqual([
    { tool: "board", title: "BOARD", alone: true },
    { tool: "beside", title: "BESIDE", alone: false },
  ]);
  await server.close();
});

test("a server is asked at the start when an older Veynode did not keep which of its Apps need no chat", async () => {
  const store = new McpConfigStore(home);
  const command = `"${process.execPath}" "${join(home, "apps.cjs")}"`;
  store.set("older", { command, env: {}, entries: [{ tool: "board", title: "BOARD" }] });
  store.set("newer", { command, env: {}, entries: [{ tool: "board", title: "BOARD", alone: false }] });
  const servers = new McpServers(store, { get: () => defaultConfig }, { git: [] });
  servers.start();
  while (store.all().older?.entries?.[0]?.alone === undefined) await Bun.sleep(5);
  expect(store.all().older?.entries?.[0]?.alone).toBe(true);
  expect(servers.get("newer").info.status).toBe("off");
  await servers.close();
});

test("a changed server keeps what the page does not know, and its sign-in only at the same address", async () => {
  const store = new McpConfigStore(home);
  const signIn = { client: { client_id: "c" } } as never;
  store.set("mail", { url: "https://a.test/mcp", headers: { "X-Key": "secret" }, switchedOff: true, signIn });
  const servers = new McpServers(store, { get: () => defaultConfig }, { git: [] });
  expect(servers.get("mail").info.pairs).toEqual(["X-Key"]);
  const edit = (url: string, headers: Record<string, string | null>) =>
    servers.edit({ name: "mail", config: { url, headers } });

  edit("https://a.test/mcp", { "X-Key": null, "X-Team": "red" });
  expect(store.all().mail).toEqual({
    ...{ url: "https://a.test/mcp", headers: { "X-Key": "secret", "X-Team": "red" } },
    ...{ switchedOff: true, signIn },
  });
  expect(() => edit("https://a.test/mcp", { "X-Other": null })).toThrow("X-Other has no value");

  edit("https://b.test/mcp", {});
  expect(store.all().mail?.signIn).toBeUndefined();
  expect(servers.get("mail").info).toMatchObject({ target: "https://b.test/mcp", pairs: [], switchedOff: true });
  await servers.close();
});

test("a program is started once to know its icon, which is kept", async () => {
  const store = new McpConfigStore(home);
  store.set("apps", { command: `"${process.execPath}" "${join(home, "apps.cjs")}"`, env: {} });
  const own = () => new McpServers(new McpConfigStore(home), { get: () => defaultConfig }, { git: [] });
  const before = own();
  expect(await before.logo("apps")).toBe("data:image/png;base64,aWNvbg==");
  await before.close();
  const after = own();
  expect(await after.logo("apps")).toBe("data:image/png;base64,aWNvbg==");
  expect(after.get("apps").info.status).toBe("off");
  await after.close();
});

test.each([404, 400])(
  "a server with an address that was restarted gets a new session, and the call once: %i",
  async (status) => {
    let sessions = new Set<string>();
    const calls: string[] = [];
    const http = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      async fetch(request) {
        if (request.method !== "POST") return new Response(null, { status: 405 });
        const { id, method, params } = (await request.json()) as {
          id?: number;
          method: string;
          params: { protocolVersion: string };
        };
        const say = (answer: object, headers = {}) => Response.json({ jsonrpc: "2.0", id, ...answer }, { headers });
        if (method === "initialize") {
          const session = crypto.randomUUID();
          sessions.add(session);
          const { protocolVersion } = params;
          const serverInfo = { name: "http", version: "1" };
          return say(
            { result: { protocolVersion, capabilities: { tools: {} }, serverInfo } },
            { "mcp-session-id": session },
          );
        }
        const session = request.headers.get("mcp-session-id");
        if (session !== null && !sessions.has(session)) return new Response("Session not found", { status });
        if (id === undefined) return new Response(null, { status: 202 });
        if (method !== "tools/call") return say({ error: { code: -32601, message: "Method not found" } });
        calls.push(session!);
        return say({ result: { content: [{ type: "text", text: "done" }] } });
      },
    });
    const server = new McpServer("http", { url: `http://127.0.0.1:${http.port}/mcp`, headers: {} }, () => undefined);
    try {
      await server.call("work", {});
      sessions = new Set();
      const both = await Promise.all([server.call("work", {}), server.call("work", {})]);
      expect(both).toMatchObject([{ content: [{ text: "done" }] }, { content: [{ text: "done" }] }]);
      expect(calls).toHaveLength(3);
      expect(new Set(calls).size).toBe(2);
      expect(server.info.status).toBe("ready");
    } finally {
      await server.close();
      await http.stop(true);
    }
  },
);
