import type { Method, Setup } from "@veynode/protocol";
import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

import { type Piece, readPiece } from "../bench/disk";
import { envOf, GivingProjects } from "./giving-projects";
import { Refused } from "./others";
import { type Machine, SettingUp } from "./setting-up";

const ID = "0f0e0d0c-0b0a-4908-8706-050403020100";
let place: string;
let shop: string;
let home: string;
let giving: GivingProjects;
let setups: SettingUp[];
/** What the computer with the project is like now, and what it was asked. */
let source: { isOnline: boolean; breaksAfter: number; pieces: number[]; asked: string[] };

const run = (folder: string, ...args: string[]) => {
  const { stdout, stderr, exitCode } = Bun.spawnSync(["git", ...args], { cwd: folder });
  if (exitCode !== 0) throw new Error(stderr.toString());
  return stdout.toString().trim();
};

beforeEach(() => {
  place = realpathSync(mkdtempSync(join(tmpdir(), "veynode-setting-up-")));
  shop = join(place, "from", "Developer", "shop");
  home = join(place, "to");
  mkdirSync(shop, { recursive: true });
  mkdirSync(home);
  run(shop, "init", "--quiet", "--initial-branch=main");
  run(shop, "config", "user.name", "Sam");
  run(shop, "config", "user.email", "sam@example.com");
  writeFileSync(join(shop, ".gitignore"), ".env\n");
  writeFileSync(join(shop, "a.txt"), "one\n");
  // Enough for some pieces: nothing packs this.
  writeFileSync(
    join(shop, "large"),
    Buffer.concat(Array.from({ length: 48 }, () => crypto.getRandomValues(Buffer.alloc(65_536)))),
  );
  run(shop, "add", "--all");
  run(shop, "commit", "--quiet", "-m", "One");
  writeFileSync(join(shop, ".env"), "KEY=secret\n");
  giving = new GivingProjects(join(place, "data-from"), () => {});
  source = { isOnline: true, breaksAfter: Infinity, pieces: [], asked: [] };
  setups = [];
});
afterEach(() => {
  giving.close();
  for (const one of setups) one.close();
  rmSync(place, { recursive: true, force: true });
});

type Until = (is: (setup: Setup) => boolean) => Promise<Setup>;
function start(machine: Partial<Machine> = {}): { setting: SettingUp; until: Until } {
  let changed = Promise.withResolvers<void>();
  const refusing = async <T>(work: () => Promise<T>): Promise<T> => {
    try {
      return await work();
    } catch (error) {
      throw new Refused((error as Error).message);
    }
  };
  const answers: Partial<Record<Method, (params: never) => Promise<unknown>>> = {
    "project/pack": (params) => giving.pack(params),
    "project/env": ({ path }: { path: string }) => envOf(path),
    "project/packed": async ({ id }: { id: string }) => giving.letGo(id),
  };
  const setting = new SettingUp({
    // Git runs inside the destination, even when the node was started with a relative home.
    home: relative(process.cwd(), join(place, "data-to")),
    machine: { home, hasGit: async () => true, free: async () => 1e12, againMs: 5, ...machine },
    nameOf: () => "MacBook Pro",
    isOnline: () => source.isOnline,
    ask: async (_, method, params) => {
      source.asked.push(method);
      return (await refusing(() => answers[method]!(params as never))) as never;
    },
    piece: async (_, which: Piece) => {
      if (source.pieces.length >= source.breaksAfter) {
        source.isOnline = false;
        throw new Error("The line broke");
      }
      source.pieces.push(which.from);
      return await refusing(() => readPiece(which));
    },
    stayAwake: () => {},
    onChange: () => {
      changed.resolve();
      changed = Promise.withResolvers();
    },
  });
  setups.push(setting);
  setting.start();
  const until: Until = async (is) => {
    for (;;) {
      const { promise } = changed;
      const setup = setting.get(ID);
      if (setup && is(setup)) return setup;
      await promise;
    }
  };
  return { setting, until };
}
const bring = (more: object = {}) => ({
  ...{ id: ID, from: "far", path: shop, within: "", name: "shop", fromHome: "Developer/shop" },
  ...{ changes: true, env: false, install: false, ...more },
});
const isOver = ({ is }: Setup) => is === "done" || is === "failed";

test("comes to the same place in the home folder, and leaves nothing behind", async () => {
  const { setting, until } = start();
  await setting.begin(bring());
  // Asked once more, as the answer was lost.
  await setting.begin(bring());
  const setup = await until(isOver);
  const to = join(home, "Developer", "shop");
  expect(setup).toMatchObject({
    is: "done",
    folder: to,
    from: "MacBook Pro",
    steps: [{ kind: "project", is: "done" }],
  });
  expect(setup.arrived).toBe(setup.bytes!);
  expect(readdirSync(join(home, "Developer"))).toEqual(["shop"]);
  expect(run(to, "status", "--porcelain")).toBe("");
  // It was not asked for, so it does not come along.
  expect(existsSync(join(to, ".env"))).toBe(false);
  expect(source.asked).not.toContain("project/env");
  expect(readdirSync(join(place, "data-from", "given-projects"))).toEqual([]);
  expect(readdirSync(join(place, "data-to", "setups", ID))).toEqual(["setup.json"]);
});

test("never goes into a folder that is there", async () => {
  mkdirSync(join(home, "Developer", "shop"), { recursive: true });
  writeFileSync(join(home, "Developer", "shop", "mine"), "");
  const { setting, until } = start();
  expect((await setting.place({ name: "shop", fromHome: "Developer/shop" })).folder).toBe(
    join(home, "Developer", "shop-2"),
  );
  await setting.begin(bring());
  expect((await until(isOver)).folder).toBe(join(home, "Developer", "shop-2"));
  expect(readdirSync(join(home, "Developer", "shop"))).toEqual(["mine"]);
});

test("stays in the home folder, whatever the other computer says of the place", async () => {
  const { setting } = start();
  for (const fromHome of ["../../etc/shop", "/etc/shop", "a/../../shop"])
    expect((await setting.place({ name: "shop", fromHome })).folder).toBe(join(home, "shop"));
  expect((await setting.place({ name: "../shop" })).folder).toBe(join(home, "shop"));
});

test("waits when the other computer goes away in the middle, and goes on from there", async () => {
  source.breaksAfter = 1;
  const { setting, until } = start();
  await setting.begin(bring());
  const waiting = await until(({ is }) => is === "waiting");
  expect(waiting.arrived).toBeGreaterThan(0);
  source.breaksAfter = Infinity;
  source.isOnline = true;
  setting.look();
  expect((await until(isOver)).is).toBe("done");
  // Nothing came twice.
  expect(source.pieces.filter((from) => from === 0)).toHaveLength(1);
});

test("goes on after a restart in the middle", async () => {
  source.breaksAfter = 1;
  const first = start();
  await first.setting.begin(bring({ env: true }));
  await first.until(({ is }) => is === "waiting");
  first.setting.close();
  source.breaksAfter = Infinity;
  source.isOnline = true;
  const { until } = start();
  expect((await until(isOver)).is).toBe("done");
  expect(source.pieces.filter((from) => from === 0)).toHaveLength(1);
  expect(readFileSync(join(home, "Developer", "shop", ".env"), "utf8")).toBe("KEY=secret\n");
});

test("begins anew with what the other computer has packed anew", async () => {
  source.breaksAfter = 1;
  const { setting, until } = start();
  await setting.begin(bring());
  await until(({ is }) => is === "waiting");
  giving.letGo(ID);
  writeFileSync(join(shop, "a.txt"), "two\n");
  source.breaksAfter = Infinity;
  source.isOnline = true;
  setting.look();
  expect((await until(isOver)).is).toBe("done");
  expect(readFileSync(join(home, "Developer", "shop", "a.txt"), "utf8")).toBe("two\n");
});

test("says how much room is missing before anything comes", async () => {
  let free = 1000;
  const { setting, until } = start({ free: async () => free });
  await setting.begin(bring());
  const { why } = await until(isOver);
  expect(why).toMatchObject({ kind: "room", free: 1000 });
  expect(source.pieces).toEqual([]);
  free = 1e12;
  setting.again(ID);
  expect((await until(isOver)).is).toBe("done");
});

test("waits for Git once macOS installs it", async () => {
  let hasGit = false;
  let asked = 0;
  const { setting, until } = start({ hasGit: async () => hasGit, installGit: async () => void asked++ });
  await setting.begin(bring());
  expect((await until(isOver)).why).toEqual({ kind: "git", canInstall: true });
  await setting.installGit(ID);
  expect(asked).toBe(1);
  hasGit = true;
  expect((await until(({ is }) => is === "done")).is).toBe("done");
});

/** What installs for the time of `work`. It is the shell: one that signs in would find the real programs. */
async function withShell(script: string, work: () => Promise<void>): Promise<void> {
  const { SHELL } = process.env;
  process.env.SHELL = join(place, "shell");
  writeFileSync(process.env.SHELL, `#!/bin/sh\n[ "$3" = "bun install" ] || exec /bin/sh "$@"\n${script}\n`, {
    mode: 0o755,
  });
  try {
    await work();
  } finally {
    if (SHELL === undefined) delete process.env.SHELL;
    else process.env.SHELL = SHELL;
  }
}

test("keeps the project when its dependencies cannot be installed", async () => {
  writeFileSync(join(shop, "bun.lock"), "as it came");
  await withShell("echo other > bun.lock; echo no such package; exit 1", async () => {
    const { setting, until } = start();
    await setting.begin(bring({ install: true }));
    const failed = await until(isOver);
    expect(failed.why).toEqual({ kind: "install", said: "no such package" });
    expect(failed.steps.map(({ is }) => is)).toEqual(["done", "failed"]);
    expect(failed.command).toBe("bun install");
    expect(setting.toFix(ID)).toContain("no such package");
    // Another version of the program may write it anew, and nobody has changed the project.
    expect(readFileSync(join(failed.folder, "bun.lock"), "utf8")).toBe("as it came");
    setting.anyway(ID);
    expect(setting.get(ID)).toMatchObject({ is: "done", steps: [{ is: "done" }, { is: "skipped" }] });
  });
});

test.skipIf(process.platform === "win32")("ends an install that a node before it left running", async () => {
  writeFileSync(join(shop, "bun.lock"), "as it came");
  const data = join(place, "data-to", "setups", ID);
  const slow = "echo other > bun.lock; echo $$ >> ../ran; [ $(wc -l < ../ran) -gt 1 ] || sleep 600";
  await withShell(slow, async () => {
    const first = start();
    await first.setting.begin(bring({ install: true }));
    // As it is on the disk when the node is killed in the middle of it.
    const saved = () => existsSync(join(data, "setup.json")) && readFileSync(join(data, "setup.json"), "utf8");
    while (!(saved() || "").includes('"installing"')) await Bun.sleep(5);
    const ran = join(home, "Developer", "ran");
    while (!existsSync(ran) || readFileSync(ran, "utf8") === "") await Bun.sleep(5);
    const { until } = start();
    const { folder } = await until(({ is }) => is === "done");
    const [pid] = readFileSync(ran, "utf8").split("\n");
    expect(readFileSync(ran, "utf8").trim().split("\n")).toHaveLength(2);
    expect(Bun.spawnSync(["ps", "-o", "stat=", "-p", pid!]).stdout.toString().trim()).not.toMatch(/^[^Z]/);
    expect(readFileSync(join(folder, "bun.lock"), "utf8")).toBe("as it came");
  });
});

test("takes away what it began for a chat that is gone, and nothing else", async () => {
  source.breaksAfter = 1;
  const { setting, until } = start();
  await setting.begin(bring());
  await until(({ is }) => is === "waiting");
  setting.drop(ID);
  expect(readdirSync(join(home, "Developer"))).toEqual([]);
  expect(readdirSync(join(place, "data-to", "setups"))).toEqual([]);
  expect(statSync(shop).isDirectory()).toBe(true);
});
