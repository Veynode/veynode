import { afterEach, beforeEach, expect, jest, test } from "bun:test";

import { OwnCommands } from "./own-commands";
import type { Ran } from "./terminal";
import type { Terminals } from "./terminals";

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

type Fake = { text: string; isOver: boolean; code?: number; isSecret?: boolean; typed: string[] };

/** Terminals whose commands print and end when the test says so. */
function setup() {
  const all = new Map<string, Fake>();
  const terminals = {
    own: () => [...all.keys()].map((id) => ({ id, title: id })),
    addOwn: () => {
      const id = `t${all.size + 1}`;
      all.set(id, { text: "", isOver: true, typed: [] });
      return id;
    },
    get: (id: string) => {
      const one = all.get(id)!;
      return {
        run: async () => void Object.assign(one, { text: "", isOver: false, code: undefined, isSecret: false }),
        ran: async (from?: number): Promise<Ran> => ({
          ...{ from: 0, end: one.text.length, isOver: one.isOver, code: one.code },
          askedAt: one.isSecret ? one.text.length : undefined,
          ...(from !== undefined && { output: one.text.slice(from), isCut: false }),
        }),
        typeIn: async (text: string) => {
          if (one.isOver) return "over";
          if (one.isSecret && text !== "\x03") return "secret";
          one.typed.push(text);
          return "typed";
        },
      };
    },
  } as unknown as Pick<Terminals, "own" | "addOwn" | "get">;
  const commands = new OwnCommands(terminals, "/");
  const run = async (command: string, signal?: AbortSignal) =>
    commands.use((await commands.start(command, "", signal)).terminal, {}, { signal });
  return { all, commands, run };
}

/** Lets time go by, with what waits for it. */
async function pass(ms: number) {
  for (let at = 0; at < ms; at += 100) {
    for (let i = 0; i < 20; i++) await Promise.resolve();
    jest.advanceTimersByTime(100);
  }
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

test("the agent hears how a command ended, and the next one takes the same terminal", async () => {
  const { all, run } = setup();
  for (const code of [0, 2]) {
    const said = run("make");
    await pass(200);
    Object.assign(all.get("t1")!, { text: "\x1b[31mdone\x1b[0m\r\n", isOver: true, code });
    await pass(200);
    expect(await said).toEqual({ terminal: "t1", title: "t1", state: "over", code, output: "done" });
  }
  expect(all.size).toBe(1);
});

test("one that goes on is told of in time, and then only what is new", async () => {
  const { all, commands, run } = setup();
  const first = run("make");
  await pass(100);
  all.get("t1")!.text = "one\n";
  await pass(46_000);
  expect(await first).toMatchObject({ state: "runs", output: "one" });
  const second = run("ls");
  await pass(100);
  expect([...all.keys()]).toEqual(["t1", "t2"]);
  Object.assign(all.get("t1")!, { text: "one\ntwo\n", isOver: true, code: 0 });
  const rest = commands.use("t1", {});
  await pass(200);
  expect(await rest).toMatchObject({ state: "over", output: "two" });
  all.get("t2")!.isOver = true;
  await pass(200);
  await second;
});

test("a question is told of once nothing comes after it, and not again before the answer does something", async () => {
  const { all, commands, run } = setup();
  const asked = run("apt install x");
  await pass(100);
  all.get("t1")!.text = "Go on? [y/N] ";
  await pass(3500);
  expect(await asked).toMatchObject({ state: "asks", output: "Go on? [y/N]" });
  const answered = commands.use("t1", { text: "y" });
  await pass(5000);
  Object.assign(all.get("t1")!, { text: "Go on? [y/N] y\r\nOK\r\n", isOver: true, code: 0 });
  await pass(200);
  expect(await answered).toMatchObject({ state: "over", output: "y\nOK" });
  expect(all.get("t1")!.typed).toEqual(["y\r"]);
});

test("where a secret is asked for the agent types nothing", async () => {
  const { all, commands, run } = setup();
  const said = run("sudo ls");
  await pass(100);
  Object.assign(all.get("t1")!, { text: "Password:", isSecret: true });
  await pass(300);
  expect(await said).toMatchObject({ state: "secret", output: "Password:" });
  await expect(commands.use("t1", { text: "guess" })).rejects.toThrow("Only the person");
  await expect(commands.use("t7", { key: "ctrl_c" })).rejects.toThrow("no terminal of yours");
});

test("a command that nobody waits for any more is interrupted", async () => {
  const { all, run } = setup();
  const call = new AbortController();
  const said = run("sleep 100", call.signal);
  said.catch(() => {});
  await pass(200);
  call.abort();
  await pass(200);
  await expect(said).rejects.toThrow();
  expect(all.get("t1")!.typed).toEqual(["\x03"]);
});
