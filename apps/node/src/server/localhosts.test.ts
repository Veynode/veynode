import type { Stream } from "@veynode/link";
import { OLDEST_PROTOCOL, PROTOCOL_VERSION, type Route } from "@veynode/protocol";
import { afterEach, expect, jest, test } from "bun:test";
import { connect, createServer, type Server, type Socket } from "node:net";

import { giveLocalhost, Localhosts } from "./localhosts";

const ends: (() => unknown)[] = [];
afterEach(async () => {
  jest.useRealTimers();
  for (const end of ends.splice(0).toReversed()) await end();
});

const until = async (is: () => boolean) => {
  while (!is()) await Bun.sleep(2);
};

/** Two ends of one stream. What is sent is with the other one a moment later, in order. */
function pair(): [Stream, Stream] {
  const make = (): Stream => ({
    send: () => {},
    close: () => {},
    waits: () => 0,
    onMessage: () => {},
    onClose: () => {},
  });
  const [a, b] = [make(), make()];
  let isOpen = true;
  for (const [from, to] of [
    [a, b],
    [b, a],
  ] as const) {
    from.send = (data) => {
      const copy = typeof data === "string" ? data : data.slice();
      queueMicrotask(() => isOpen && to.onMessage(copy));
    };
    from.close = () => {
      if (!isOpen) return;
      isOpen = false;
      queueMicrotask(() => to.onClose());
    };
  }
  return [a, b];
}

/** This computer and another one, which are both this one. `own`: ports of Veynode's there. */
function computers({ own = [] as number[], route = undefined as Route | undefined } = {}) {
  const ways: Stream[] = [];
  let changes = 0;
  const here = new Localhosts({
    open: () => {
      const [near, far] = pair();
      ways.push(far);
      let tunnel: Awaited<ReturnType<typeof giveLocalhost>> | undefined;
      far.onMessage = async (data) => {
        if (typeof data !== "string") return tunnel?.hear(data);
        const { id, params } = JSON.parse(data) as { id: number; params: { port: number } };
        try {
          tunnel = await giveLocalhost(params.port, far, async (port) => own.includes(port));
          far.send(JSON.stringify({ id, result: null }));
        } catch (error) {
          far.send(JSON.stringify({ id, error: (error as Error).message }));
        }
      };
      far.onClose = () => tunnel?.close();
      far.send(JSON.stringify({ event: "hello", protocol: PROTOCOL_VERSION, oldest: OLDEST_PROTOCOL }));
      return near;
    },
    route: () => route,
    onChange: () => changes++,
  });
  ends.push(() => here.stop());
  const open = (port: number) => here.open({ computer: "mini", url: `http://localhost:${port}/a?b#c`, sessionId: "s" });
  return { here, open, ways, changes: () => changes };
}

async function listen(
  onSocket: (socket: Socket) => void,
  host = "127.0.0.1",
): Promise<{ port: number; server: Server }> {
  const all = new Set<Socket>();
  const server = createServer({ allowHalfOpen: true }, (socket) => {
    all.add(socket);
    socket.on("error", () => {});
    onSocket(socket);
  });
  await new Promise<void>((resolve) => server.listen(0, host, resolve));
  ends.push(() => {
    for (const one of all) one.destroy();
    server.close();
  });
  return { port: (server.address() as { port: number }).port, server };
}
const portOf = (url: string) => Number(new URL(url).port);
const dial = async (port: number, host = "127.0.0.1") => {
  const socket = connect({ port, host, allowHalfOpen: true });
  ends.push(() => socket.destroy());
  await new Promise((resolve, reject) => socket.once("connect", resolve).once("error", reject));
  socket.on("error", () => {});
  return socket;
};

test("large bodies come through whole both ways, several at once, by both names of this computer", async () => {
  const body = crypto.getRandomValues(new Uint8Array(65_536));
  const large = Buffer.concat(Array.from({ length: 160 }, (_, i) => Buffer.from(body.map((byte) => byte ^ i))));
  const sum = Bun.hash(large);
  const server = Bun.serve({
    ...{ hostname: "127.0.0.1", port: 0, maxRequestBodySize: 1e9 },
    fetch: async (request) =>
      request.method === "POST" ? new Response(String(Bun.hash(await request.arrayBuffer()))) : new Response(large),
  });
  ends.push(() => server.stop(true));
  const { open } = computers();
  const url = await open(server.port!);
  expect(new URL(url)).toMatchObject({ pathname: "/a", search: "?b", hash: "#c" });
  expect(portOf(url)).not.toBe(server.port!);
  const asks = Array.from({ length: 12 }, async (_, i) => {
    const at = `http://${i % 3 ? "127.0.0.1" : "[::1]"}:${portOf(url)}`;
    if (i % 2) return String(Bun.hash(await (await fetch(at)).arrayBuffer()));
    return await (await fetch(at, { method: "POST", body: large })).text();
  });
  expect(new Set(await Promise.all(asks))).toEqual(new Set([String(sum)]));
});

test("who takes it slowly holds back the one that sends, and nobody else", async () => {
  let sent = 0;
  const { port } = await listen((socket) => {
    socket.once("data", (asked) => {
      if (String(asked) !== "much") return void socket.end("little");
      const piece = Buffer.alloc(65_536);
      const more = () => {
        while (sent < 200e6) {
          sent += piece.length;
          if (!socket.write(piece)) return void socket.once("drain", more);
        }
        socket.end();
      };
      more();
    });
  });
  const { open } = computers();
  const at = portOf(await open(port));
  const slow = await dial(at);
  slow.pause();
  slow.write("much");
  let before = -1;
  while (before !== sent || sent === 0) {
    before = sent;
    await Bun.sleep(100);
  }
  // The window, and what the system itself keeps for each of the sockets.
  expect(sent).toBeLessThan(20e6);
  const quick = await dial(at);
  quick.write("much?");
  expect(String(await new Promise((resolve) => quick.once("data", resolve)))).toBe("little");
  let got = 0;
  slow.on("data", (bytes) => (got += bytes.length));
  slow.resume();
  await new Promise((resolve) => slow.once("end", resolve));
  expect(got).toBe(sent);
});

test("one side can be done while the other still speaks, and a reset is one there too", async () => {
  const codes: string[] = [];
  const { port } = await listen((socket) => {
    let said = "";
    socket.on("data", (bytes) => (said += String(bytes)));
    socket.on("end", () => socket.end(`heard ${said}`));
    socket.on("error", (error: NodeJS.ErrnoException) => codes.push(error.code!));
  });
  const { open } = computers();
  const at = portOf(await open(port));
  const one = await dial(at);
  one.end("all of it");
  let answer = "";
  one.on("data", (bytes) => (answer += String(bytes)));
  await new Promise((resolve) => one.once("end", resolve));
  expect(answer).toBe("heard all of it");

  const two = await dial(at);
  two.write("some");
  await Bun.sleep(20);
  two.resetAndDestroy();
  await until(() => codes.length > 0);
  expect(codes).toEqual(["ECONNRESET"]);
});

test("a broken way ends its connections, and the next one makes another", async () => {
  const { port } = await listen((socket) => socket.on("data", (bytes) => socket.write(bytes)));
  const { open, ways, here } = computers();
  const at = portOf(await open(port));
  const one = await dial(at);
  one.write("a");
  await new Promise((resolve) => one.once("data", resolve));
  const closed = new Promise((resolve) => one.once("close", resolve));
  ways[0]!.close();
  await closed;
  expect(here.list()).toHaveLength(1);
  const two = await dial(at);
  two.write("b");
  expect(String(await new Promise((resolve) => two.once("data", resolve)))).toBe("b");
  expect(ways).toHaveLength(2);
});

test("a server that listens only by IPv6 is found, and a second look at the same one opens nothing new", async () => {
  const { port } = await listen((socket) => socket.end("six"), "::1");
  const { open, here, changes } = computers();
  const [one, two] = await Promise.all([open(port), open(port)]);
  expect(one).toBe(two);
  const socket = await dial(portOf(one));
  expect(String(await new Promise((resolve) => socket.once("data", resolve)))).toBe("six");
  expect(here.list()).toEqual([{ id: `mini ${port}`, computer: "mini", sessionId: "s", url: one }]);
  expect(changes()).toBe(1);

  here.end(here.list()[0]!.id);
  expect([here.list(), changes()]).toEqual([[], 2]);
  await until(() => socket.destroyed);
  await expect(dial(portOf(one))).rejects.toThrow();
});

test("it ends some time after the server did, though a browser keeps its half of a connection, or without any", async () => {
  jest.useFakeTimers();
  /** The timers, and what the sockets do in between. */
  const pass = async (ms: number) => {
    for (let at = 0; at < ms; at += 5_000) {
      jest.advanceTimersByTime(5_000);
      for (let turns = 0; turns < 20; turns++) await new Promise((resolve) => setImmediate(resolve));
    }
  };
  const open: Socket[] = [];
  const { port, server } = await listen((socket) => open.push(socket));
  const { open: bring, here } = computers();
  const socket = await dial(portOf(await bring(port)));
  // It is answered, however long nothing is said.
  await pass(40 * 60_000);
  expect(here.list()).toHaveLength(1);
  const hasEnded = new Promise((resolve) => socket.once("end", resolve));
  socket.resume();
  server.close();
  for (const one of open) one.end();
  await hasEnded;
  for (let ms = 0; ms < 50_000 && here.list().length > 0; ms += 5_000) await pass(5_000);
  expect(here.list()).toEqual([]);

  const other = await listen((one) => one.end());
  await bring(other.port);
  await pass(25 * 60_000);
  expect(here.list()).toHaveLength(1);
  await pass(6 * 60_000);
  expect(here.list()).toEqual([]);
});

test("a port that another program here has on all addresses is left to it", async () => {
  // As AirPlay has 5000 on a Mac: to listen on one address there works all the same.
  const { port } = await listen((socket) => socket.end("there"), "0.0.0.0");
  const { open } = computers();
  const at = portOf(await open(port));
  expect(at).not.toBe(port);
  const socket = await dial(at);
  expect(String(await new Promise((resolve) => socket.once("data", resolve)))).toBe("there");
});

test("Veynode's own ports are refused, also one that became its own meanwhile, and so is what is not there", async () => {
  const { port } = await listen((socket) => socket.end("secret"));
  const own = [port];
  const { open, here } = computers({ own });
  await expect(open(port)).rejects.toThrow("Veynode itself");
  own.pop();
  const at = portOf(await open(port));
  own.push(port);
  const socket = connect({ port: at, host: "127.0.0.1" });
  let got = "";
  socket.on("data", (bytes) => (got += String(bytes)));
  socket.on("error", () => {});
  await new Promise((resolve) => socket.once("close", resolve));
  expect(got).toBe("");
  await expect(here.open({ computer: "mini", url: "http://192.168.1.4:80/", sessionId: "s" })).rejects.toThrow(
    "no page",
  );
  await expect(open(1)).rejects.toThrow("Nothing answers at localhost:1");
  expect(here.list()).toHaveLength(1);
});

test("the relay gets no more than its share", async () => {
  const large = new Uint8Array(5.5 * 1024 * 1024);
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response(large) });
  ends.push(() => server.stop(true));
  const { open } = computers({ route: { by: "relay" } });
  const url = await open(server.port!);
  const began = performance.now();
  expect((await (await fetch(url)).arrayBuffer()).byteLength).toBe(large.length);
  // Three seconds' worth at once, and then a megabyte a second, of which the window is ahead.
  expect(performance.now() - began).toBeGreaterThan(1000);
});
