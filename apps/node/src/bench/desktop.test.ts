import { expect, jest, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Desktop, findEngine } from "./desktop";
import { inputOf } from "./file-drag";

test("an engine that was missing is looked for again, and says itself why it does not start", async () => {
  const home = mkdtempSync(join(tmpdir(), "veynode-desktop-"));
  const program = join(home, "engine");
  writeFileSync(program, "#!/bin/sh\necho 'No permission to record' >&2\nexit 1\n", { mode: 0o755 });
  let found: string | undefined;
  const desktop = new Desktop(home, () => found);
  const open = () => desktop.watch(false, { send: () => {}, closed: () => {} }).opened;
  try {
    await expect(open()).rejects.toThrow("needs screen-relay");
    found = program;
    await expect(open()).rejects.toThrow("No permission to record");
  } finally {
    desktop.stop();
    rmSync(home, { recursive: true, force: true });
  }
});

test("who controls the desktop chooses the display, and who only watches does not", async () => {
  const home = mkdtempSync(join(tmpdir(), "veynode-desktop-"));
  const program = (name: string, code: string) => {
    writeFileSync(join(home, name), `#!${process.execPath}\n${code}`, { mode: 0o755 });
    return join(home, name);
  };
  const displays = program("displays", 'console.log(\'[{"id":"1","name":"Main"},{"id":"2","name":"Other"}]\')');
  // Says which display it was started for.
  const engine = program(
    "engine",
    `const arg = (name) => process.argv[process.argv.indexOf(name) + 1];
    Bun.serve({
      hostname: "127.0.0.1",
      port: Number(arg("--port")),
      fetch: (request, server) => (server.upgrade(request) ? undefined : new Response("")),
      websocket: { open: (socket) => void socket.send(Buffer.from(arg("--output"))), message() {} },
    });`,
  );
  const desktop = new Desktop(home, () => engine, undefined, { displays, hands: [] });
  const open = async (control: boolean, display?: string) => {
    const [said, closed] = [Promise.withResolvers<string>(), Promise.withResolvers<boolean>()];
    const page = { send: (text: Uint8Array) => said.resolve(new TextDecoder().decode(text)), closed: closed.resolve };
    const shown = await desktop.watch(control, page, { display }).opened;
    expect(await said.promise).toBe(shown.display!);
    return { ...shown, closed: closed.promise };
  };
  try {
    const first = await open(true);
    expect(first).toMatchObject({ display: "1", displays: [{ name: "Main" }, { name: "Other" }] });
    expect(await open(false, "2")).toMatchObject({ display: "1" });
    expect(await open(true, "2")).toMatchObject({ display: "2" });
    // As when another page takes over: it can take it back.
    expect(await first.closed).toBe(true);
    // One that did not choose leaves it as it is, and so does one that is not there any more.
    expect(await open(true)).toMatchObject({ display: "2" });
    expect(await open(true, "3")).toMatchObject({ display: "2" });
  } finally {
    desktop.stop();
    rmSync(home, { recursive: true, force: true });
  }
});

test("a page that has gone while the displays are listed changes nothing for the others", async () => {
  const home = mkdtempSync(join(tmpdir(), "veynode-desktop-"));
  const program = (name: string, code: string) => {
    writeFileSync(join(home, name), `#!${process.execPath}\n${code}`, { mode: 0o755 });
    return join(home, name);
  };
  const displays = program("displays", 'console.log(\'[{"id":"1","name":"Main"},{"id":"2","name":"Other"}]\')');
  const engine = program(
    "engine",
    `Bun.serve({
      hostname: "127.0.0.1",
      port: Number(process.argv[process.argv.indexOf("--port") + 1]),
      fetch: (request, server) => (server.upgrade(request) ? undefined : new Response("")),
      websocket: { message() {} },
    });`,
  );
  const desktop = new Desktop(home, () => engine, undefined, { displays, hands: [] });
  let ended = false;
  try {
    await desktop.watch(true, { send: () => {}, closed: () => (ended = true) }, { display: "1" }).opened;
    const short = desktop.watch(true, { send: () => {}, closed: () => {} }, { display: "2" });
    short.watching.leave();
    expect(await short.opened).toMatchObject({ display: "1" });
    expect(ended).toBe(false);
    expect(desktop.isControlled).toBe(true);
  } finally {
    desktop.stop();
    rmSync(home, { recursive: true, force: true });
  }
});

test("a display that is chosen while the engine starts for another one stays", async () => {
  const home = mkdtempSync(join(tmpdir(), "veynode-desktop-"));
  const program = (name: string, code: string) => {
    writeFileSync(join(home, name), `#!${process.execPath}\n${code}`, { mode: 0o755 });
    return join(home, name);
  };
  const displays = program("displays", 'console.log(\'[{"id":"1","name":"Main"},{"id":"2","name":"Other"}]\')');
  // For the first display it never gets ready.
  const engine = program(
    "engine",
    `const arg = (name) => process.argv[process.argv.indexOf(name) + 1];
    console.error("Starting");
    await Bun.write(${JSON.stringify(home)} + "/started-" + arg("--output"), "");
    if (arg("--output") === "1") setInterval(() => {}, 1000);
    else Bun.serve({
      hostname: "127.0.0.1",
      port: Number(arg("--port")),
      fetch: (request, server) => (server.upgrade(request) ? undefined : new Response("")),
      websocket: { message() {} },
    });`,
  );
  const desktop = new Desktop(home, () => engine, undefined, { displays, hands: [] });
  let ended = false;
  const open = (display: string) =>
    desktop.watch(true, { send: () => {}, closed: () => (ended = true) }, { display }).opened;
  try {
    const first = open("1").then(
      () => "opened",
      (error: Error) => error.message,
    );
    while (!existsSync(join(home, "started-1"))) await Bun.sleep(10);
    expect(await open("2")).toMatchObject({ display: "2" });
    expect(await first).toBe("Another page has chosen another display");
    expect(desktop.isControlled).toBe(true);
    expect(ended).toBe(false);
  } finally {
    desktop.stop();
    rmSync(home, { recursive: true, force: true });
  }
});

test("who only watches goes with the agent to its display, unless somebody has the control", async () => {
  const home = mkdtempSync(join(tmpdir(), "veynode-desktop-"));
  const program = (name: string, code: string) => {
    writeFileSync(join(home, name), `#!${process.execPath}\n${code}`, { mode: 0o755 });
    return join(home, name);
  };
  const displays = program("displays", 'console.log(\'[{"id":"1","name":"Main"},{"id":"2","name":"Other"}]\')');
  const engine = program(
    "engine",
    `Bun.serve({
      hostname: "127.0.0.1",
      port: Number(process.argv[process.argv.indexOf("--port") + 1]),
      fetch: (request, server) => (server.upgrade(request) ? undefined : new Response("")),
      websocket: { message() {} },
    });`,
  );
  const desktop = new Desktop(home, () => engine, undefined, { displays, hands: [] });
  let agent: string | undefined;
  desktop.agentsDisplay = () => Promise.resolve(agent);
  const open = async (control: boolean, display?: string) => {
    const { promise: closed, resolve } = Promise.withResolvers<boolean>();
    const { opened, watching } = desktop.watch(control, { send: () => {}, closed: resolve }, { display });
    return { ...(await opened), watching, closed };
  };
  try {
    const first = await open(false);
    expect(first.display).toBe("1");
    agent = "2";
    desktop.follow();
    expect(await first.closed).toBe(true);
    // The page asks for the display it had.
    const second = await open(false, "1");
    expect(second.display).toBe("2");
    const person = await open(true, "1");
    expect(await second.closed).toBe(true);
    expect(await open(false)).toMatchObject({ display: "1" });
    expect(desktop.isControlled).toBe(true);
    person.watching.leave();
    expect(await open(false)).toMatchObject({ display: "2" });
  } finally {
    desktop.stop();
    rmSync(home, { recursive: true, force: true });
  }
});

test("a page whose stream has ended by itself has the control until it comes back, but not against another one", async () => {
  const home = mkdtempSync(join(tmpdir(), "veynode-desktop-"));
  const engine = join(home, "engine");
  // Ends a stream at the first word, as one of screen-relay whose pictures come too late.
  writeFileSync(
    engine,
    `#!${process.execPath}
    Bun.serve({
      hostname: "127.0.0.1",
      port: Number(process.argv[process.argv.indexOf("--port") + 1]),
      fetch: (request, server) => (server.upgrade(request) ? undefined : new Response("")),
      websocket: { message: (socket) => socket.close(1000) },
    });`,
    { mode: 0o755 },
  );
  const desktop = new Desktop(home, () => engine);
  type Shown = ReturnType<Desktop["watch"]> & { closed: Promise<boolean> };
  const open = (after?: Shown, comesBack = false): Shown => {
    const { promise: closed, resolve } = Promise.withResolvers<boolean>();
    const watched = desktop.watch(true, { send: () => {}, closed: resolve }, { after: after?.watching, comesBack });
    // As the server does with what was on the channel.
    after?.watching.leave();
    return { ...watched, closed };
  };
  const end = async (page: Shown) => {
    await page.opened;
    page.watching.type(new Uint8Array([1]));
    expect(await page.closed).toBe(false);
  };
  try {
    const first = open();
    await end(first);
    // No agent acts there in between, also when another page only looks in.
    expect(desktop.isControlled).toBe(true);
    const short = open();
    short.watching.leave();
    await short.opened;
    expect(desktop.isControlled).toBe(true);
    expect(await desktop.clipboard(first.watching, "text")).toBe("text");
    const second = open(first);
    expect(desktop.isControlled).toBe(true);
    await end(second);
    const other = open();
    const third = open(second);
    await expect(third.opened).rejects.toThrow("has the control");
    expect(await third.closed).toBe(true);
    await other.opened;
    third.watching.leave();
    expect(desktop.isControlled).toBe(true);
    // One that only watched, until the agent beside it was done.
    const watcher = open(undefined, true);
    await expect(watcher.opened).rejects.toThrow("has the control");
    expect(await watcher.closed).toBe(true);
    watcher.watching.leave();
    await end(other);
    other.watching.leave();
    expect(desktop.isControlled).toBe(false);
    await open(undefined, true).opened;
    expect(desktop.isControlled).toBe(true);
  } finally {
    desktop.stop();
  }
  // Else one that was asked for just before would go on after the node.
  await expect(open().opened).rejects.toThrow("ends there");
  rmSync(home, { recursive: true, force: true });
});

test("small windows alone get fewer pictures, and all of them once somebody wants the whole screen", async () => {
  const home = mkdtempSync(join(tmpdir(), "veynode-desktop-"));
  const [engine, slow, started] = [join(home, "engine"), join(home, "slow"), join(home, "started")];
  // Says how many pictures it was started for. With few it can be too slow ever to get ready.
  writeFileSync(
    engine,
    `#!${process.execPath}
    const { existsSync, writeFileSync } = require("node:fs");
    const at = process.argv.indexOf("--fps");
    if (at > 0 && existsSync(${JSON.stringify(slow)})) {
      writeFileSync(${JSON.stringify(started)}, "");
      setInterval(() => {}, 1000);
    } else Bun.serve({
      hostname: "127.0.0.1",
      port: Number(process.argv[process.argv.indexOf("--port") + 1]),
      fetch: (request, server) => (server.upgrade(request) ? undefined : new Response("")),
      websocket: { open: (socket) => void socket.send(Buffer.from(at < 0 ? "all" : process.argv[at + 1])), message() {} },
    });`,
    { mode: 0o755 },
  );
  const open = (desktop: Desktop, who: "small" | "watches" | "controls") => {
    const said = Promise.withResolvers<string>();
    const page: { ended?: boolean } = {};
    const { opened, watching } = desktop.watch(
      who === "controls",
      {
        send: (text) => said.resolve(new TextDecoder().decode(text)),
        closed: (taken) => void (page.ended = taken),
      },
      { comesBack: who === "small" },
    );
    return { page, watching, rate: opened.then(() => said.promise) };
  };
  const first = new Desktop(home, () => engine);
  try {
    const small = open(first, "small");
    expect(await small.rate).toBe("30");
    const tab = open(first, "watches");
    expect(await tab.rate).toBe("all");
    // It hears that it is to ask for the next one, which changes nothing for the tab.
    expect(small.page.ended).toBe(true);
    small.watching.leave();
    const next = open(first, "small");
    expect(await next.rate).toBe("all");
    expect(tab.page.ended).toBeUndefined();
    jest.useFakeTimers();
    tab.watching.leave();
    expect(await open(first, "small").rate).toBe("all");
    expect(next.page.ended).toBeUndefined();
    // Nobody has come back to the whole screen for a while.
    jest.advanceTimersByTime(60_000);
    jest.useRealTimers();
    while (!next.page.ended) await Bun.sleep(1);
    expect(await open(first, "small").rate).toBe("30");
  } finally {
    jest.useRealTimers();
    first.stop();
  }
  const second = new Desktop(home, () => engine);
  try {
    writeFileSync(slow, "");
    const small = open(second, "small");
    while (!existsSync(started)) await Bun.sleep(10);
    expect(await open(second, "controls").rate).toBe("all");
    // Its engine was ended before it was there.
    expect(await small.rate).toBe("all");
    expect(second.isControlled).toBe(true);
  } finally {
    second.stop();
    rmSync(home, { recursive: true, force: true });
  }
});

test("a stream that does not open is only put down to other pages when there are as many as the engine takes", async () => {
  const home = mkdtempSync(join(tmpdir(), "veynode-desktop-"));
  const engine = join(home, "engine");
  writeFileSync(
    engine,
    `#!${process.execPath}
    let open = 0;
    Bun.serve({
      hostname: "127.0.0.1",
      port: Number(process.argv[process.argv.indexOf("--port") + 1]),
      fetch: (request, server) =>
        request.url.includes("audio") || open === 4 || !server.upgrade(request) ? new Response("", { status: 503 }) : undefined,
      websocket: { open: () => void open++, message() {} },
    });`,
    { mode: 0o755 },
  );
  const desktop = new Desktop(home, () => engine);
  const open = (sound?: "pcm") => desktop.watch(false, { send: () => {}, closed: () => {} }, { sound }).opened;
  try {
    // An engine that only fails.
    await expect(open("pcm")).rejects.toThrow(/cannot be shown$/);
    for (let i = 0; i < 4; i++) await open();
    await expect(open()).rejects.toThrow("too many pages");
  } finally {
    desktop.stop();
    rmSync(home, { recursive: true, force: true });
  }
});

test("an engine of screen-relay that Veynode cannot speak with is not taken, however new it is", () => {
  const home = mkdtempSync(join(tmpdir(), "veynode-desktop-"));
  const before = process.env.XDG_DATA_HOME;
  process.env.XDG_DATA_HOME = home;
  const install = (version: string) => {
    const folder = join(home, "screen-relay", "engine", version);
    mkdirSync(folder, { recursive: true });
    for (const name of ["relay-engine", "relay-engine.exe"]) writeFileSync(join(folder, name), "");
    return folder;
  };
  try {
    install("0.3.0");
    expect(findEngine(join(home, "own"))).toBeUndefined();
    const known = install("0.2.0");
    expect(findEngine(join(home, "own"))).toStartWith(known);
  } finally {
    if (before === undefined) delete process.env.XDG_DATA_HOME;
    else process.env.XDG_DATA_HOME = before;
    rmSync(home, { recursive: true, force: true });
  }
});

test("the mouse of a page is free again once its files are dropped, while the app under them has yet to answer", async () => {
  const home = mkdtempSync(join(tmpdir(), "veynode-desktop-"));
  const program = (name: string, code: string) => {
    writeFileSync(join(home, name), code, { mode: 0o755 });
    return join(home, name);
  };
  // Shows a picture, and says back what the mouse does.
  const engine = program(
    "engine",
    `#!${process.execPath}
    const picture = new Uint8Array(21);
    picture[5] = 1;
    Bun.serve({
      hostname: "127.0.0.1",
      port: Number(process.argv[process.argv.indexOf("--port") + 1]),
      fetch: (request, server) => (server.upgrade(request) ? undefined : new Response("")),
      websocket: { open: (socket) => void socket.send(picture), message: (socket, said) => void socket.send(said) },
    });`,
  );
  const files = program("file-drag", "#!/bin/sh\nread files; echo ready; echo lifted; read answer");
  const desktop = new Desktop(home, () => engine, undefined, { files, carries: true, hands: [] });
  const [PICTURE, PRESS, RELEASE] = [-1, 4, 5] as const;
  const heard: (number | undefined)[] = [];
  let hears = () => {};
  const hear = async (wanted: number | undefined, times = 1) => {
    while (heard.filter((one) => one === wanted).length < times) await new Promise<void>((go) => (hears = go));
  };
  const send = (message: Uint8Array) => {
    heard.push(message[5] === 1 ? PICTURE : message[20]);
    hears();
  };
  try {
    const { opened, watching } = desktop.watch(true, { send, closed: () => {} });
    await opened;
    await hear(PICTURE);
    const at = { x: 0.5, y: 0.5 };
    expect(await desktop.carry(watching, { paths: ["/a"] }, at)).toBe(true);
    // The files are held with a press of our own.
    watching.type(inputOf(0, PRESS, 1, at));
    const landed = desktop.letGo(watching, at);
    await hear(RELEASE);
    expect(heard.filter((one) => one === PRESS)).toHaveLength(1);
    watching.type(inputOf(0, PRESS, 1, at));
    await hear(PRESS, 2);
    watching.leave();
    expect((await landed).took).toBe(false);
  } finally {
    desktop.stop();
    rmSync(home, { recursive: true, force: true });
  }
});

test("a locked Windows shows its lock screen, and locking or unlocking takes the other engine", async () => {
  const home = mkdtempSync(join(tmpdir(), "veynode-desktop-"));
  const engine = join(home, "engine");
  writeFileSync(
    engine,
    `#!${process.execPath}
    Bun.serve({
      hostname: "127.0.0.1",
      port: Number(process.argv[process.argv.indexOf("--port") + 1]),
      fetch: (request, server) => (server.upgrade(request) ? undefined : new Response("")),
      websocket: { open: (socket) => void socket.send(Buffer.from("ordinary")), message() {} },
    });`,
    { mode: 0o755 },
  );
  let isLocked = true;
  // What the service would start.
  const start = () => {
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch: (request, server) => (server.upgrade(request) ? undefined : new Response("")),
      websocket: { open: (socket) => void socket.send(Buffer.from("lock screen")), message() {} },
    });
    const exited = Promise.withResolvers<void>();
    const kill = () => void server.stop(true).then(exited.resolve);
    return { port: Promise.resolve(server.port!), kill, exited: exited.promise };
  };
  const unlock = { isOn: true, isLocked: () => isLocked, start, state: () => null, set: async () => {} };
  const desktop = new Desktop(home, () => engine, undefined, { hands: [], unlock });
  const open = async () => {
    const closed = Promise.withResolvers<boolean>();
    const said = Promise.withResolvers<string>();
    const send = (message: Uint8Array) => said.resolve(new TextDecoder().decode(message));
    await desktop.watch(false, { send, closed: closed.resolve }).opened;
    return { said, closed: closed.promise };
  };
  try {
    const locked = await open();
    expect(await locked.said.promise).toBe("lock screen");
    isLocked = false;
    // Not taken over by anybody: the page asks again.
    expect(await locked.closed).toBe(false);
    expect(await (await open()).said.promise).toBe("ordinary");
    // Asked before the node has looked by itself: not the engine of before.
    isLocked = true;
    expect(await (await open()).said.promise).toBe("lock screen");
  } finally {
    desktop.stop();
    rmSync(home, { recursive: true, force: true });
  }
});
