import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import { packOutput } from "@veynode/protocol";

import { Bench } from "../bench";
import type { TerminalClient } from "./terminal-client";
import { Terminals } from "./terminals";

const GRID = { cols: 80, rows: 24 };
const PROMPT = packOutput({ position: 2, ...GRID, answers: true, bytes: new TextEncoder().encode("$ ") });

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

/** Terminals whose shells print a prompt and nothing more. */
function setup(first?: string, clean?: (text: string) => string) {
  const typed: string[] = [];
  const ended: string[] = [];
  const returned: string[] = [];
  const mainTitles: string[] = [];
  const titleListeners = new Map<string, (title: string) => void>();
  /** Whether the shell waits for a command. */
  const shell = { rests: true };
  const client = {
    get: () => ({
      isAtPrompt: () => Promise.resolve(shell.rests),
      watch: (_after: number, _grid: object, send: (output: Uint8Array) => void) => {
        setTimeout(() => send(PROMPT), 10);
        const type = (bytes: Uint8Array) => void typed.push(new TextDecoder().decode(bytes));
        return { watching: { type, ack: () => {}, resize: () => {}, leave: () => {} }, opened: Promise.resolve() };
      },
    }),
    onTitle: (id: string, hear: ((title: string) => void) | undefined) => {
      if (hear) titleListeners.set(id, hear);
      else titleListeners.delete(id);
    },
    end: (id: string) => {
      titleListeners.delete(id);
      ended.push(id);
    },
  } as unknown as TerminalClient;
  const bench = new Bench([], () => {});
  const main =
    first === undefined
      ? undefined
      : {
          id: "main",
          first,
          onChange: () => {},
          onTitle: (title: string) => void mainTitles.push(title),
          onReturn: () => returned.push("main"),
        };
  const terminals = new Terminals("/", bench, client, main, clean);
  const show = (id: string) => {
    terminals.get(id).watch(0, GRID, () => {});
    jest.advanceTimersByTime(1000);
  };
  const setTitle = (id: string, title: string) => titleListeners.get(id)?.(title);
  return { bench, client, terminals, typed, ended, returned, mainTitles, shell, show, setTitle };
}

test("a command for the person is typed in once and not started, an agent's own program is started", () => {
  const { terminals, typed, show } = setup("claude\r");
  const id = terminals.add(undefined, "sudo ls");
  for (const one of ["main", terminals.add(), id, id, "main"]) show(one);
  expect(typed).toEqual(["claude\r", "sudo ls"]);
});

test("a command that is not typed yet goes on with its terminal in the session that takes the place of another", () => {
  const before = setup();
  const next = setup();
  const id = before.terminals.add(undefined, "sudo ls");
  next.bench.open(before.bench.state.tabs[0]!);
  before.terminals.goOnIn(next.terminals);
  next.show(id);
  before.show(id);
  expect([before.typed, next.typed]).toEqual([[], ["sudo ls"]]);
});

test("a command the person runs is started by the page that shows it, once", () => {
  const { terminals, typed, show } = setup();
  const id = terminals.add(undefined, "bun run dev");
  for (let nth = 0; nth < 2; nth++) terminals.run(id);
  expect(typed).toEqual([]);
  show(id);
  expect(() => terminals.run(id)).toThrow("already");
  expect(typed).toEqual(["bun run dev\r"]);
});

test("what a session's terminal is there for is typed in anew when it runs, whatever stands behind its prompt", async () => {
  const { terminals, typed, returned, shell, show } = setup("get it");
  show("main");
  await terminals.runMain("get it");
  expect(typed).toEqual(["get it", expect.stringMatching(/[^\w\s]get it\r$/)]);
  // It runs still: Return would be an answer to what it asks.
  shell.rests = false;
  await terminals.runMain("get it");
  expect(typed).toHaveLength(2);
  shell.rests = true;
  await terminals.runMain("get it");
  expect(typed).toHaveLength(3);
  expect(returned).toEqual([]);
});

test("before the shell is there it is run by the page that shows it, and the person can press Return themselves", async () => {
  const early = setup("get it");
  await early.terminals.runMain("get it");
  early.show("main");
  expect(early.typed).toEqual(["get it\r"]);
  const { terminals, returned } = setup("get it");
  const { watching } = terminals.get("main").watch(0, GRID, () => {});
  jest.advanceTimersByTime(1000);
  watching.type(new TextEncoder().encode("x"));
  expect(returned).toEqual([]);
  watching.type(new TextEncoder().encode("\r"));
  expect(returned).toEqual(["main"]);
});

test("a terminal is taken back only while nobody has seen its command", () => {
  const { bench, terminals, ended, show } = setup();
  const [seen, unseen] = [terminals.add(undefined, "sudo ls"), terminals.add(undefined, "sudo ls")];
  show(seen);
  for (const id of [seen, unseen]) terminals.takeBack(id);
  expect(bench.all.map(({ id }) => id)).toEqual([seen]);
  expect(ended).toEqual([unseen]);
});

test("terminal titles update tabs and main sessions, clean secrets, wait for initial command, and follow moved tabs", () => {
  const { bench, client, terminals, mainTitles, show, setTitle } = setup("agy\r", (text) =>
    text.replaceAll("secret", "[hidden]"),
  );
  // Before the initial command is typed, the shell's startup prompt title is ignored.
  setTitle("main", "user@host:~");
  expect(mainTitles).toEqual([]);
  show("main");
  setTitle("main", "🏃 Determine next development steps (secret)");
  expect(mainTitles).toEqual(["🏃 Determine next development steps ([hidden])"]);

  const tabId = terminals.add();
  const titleOf = (target: Bench) => {
    const tab = target.all.find(({ id }) => id === tabId);
    return tab?.kind === "terminal" ? tab.title : undefined;
  };
  expect(titleOf(bench)).toBe("Terminal");
  setTitle(tabId, "vim secret.ts");
  expect(titleOf(bench)).toBe("vim [hidden].ts");
  // Clearing restores the default title.
  setTitle(tabId, "");
  expect(titleOf(bench)).toBe("Terminal");

  // Moving the tab to another session moves title ownership with it.
  const otherBench = new Bench([], () => {});
  const other = new Terminals("/other", otherBench, client);
  const moved = bench.state.tabs.find((tab) => tab.id === tabId);
  if (moved?.kind !== "terminal") throw new Error("expected terminal tab");
  other.take(moved, terminals);
  bench.drop(tabId);
  setTitle(tabId, "bun test");
  expect(titleOf(otherBench)).toBe("bun test");
});

test("clearing a bench tab title after a restart keeps other tabs' default names intact", () => {
  const titleListeners = new Map<string, (title: string) => void>();
  const client = {
    onTitle: (id: string, hear: ((title: string) => void) | undefined) => {
      if (hear) titleListeners.set(id, hear);
      else titleListeners.delete(id);
    },
  } as unknown as TerminalClient;
  const bench = new Bench(
    [
      { id: "terminal-1", kind: "terminal", title: "vitest", ended: false },
      { id: "terminal-2", kind: "terminal", title: "Terminal 2", ended: false },
    ],
    () => {},
  );
  new Terminals("/", bench, client);

  titleListeners.get("terminal-2")?.("");
  expect(bench.state.tabs.map((tab) => (tab.kind === "terminal" ? tab.title : undefined))).toEqual([
    "vitest",
    "Terminal 2",
  ]);
  titleListeners.get("terminal-1")?.("");
  expect(bench.state.tabs.map((tab) => (tab.kind === "terminal" ? tab.title : undefined))).toEqual([
    "Terminal",
    "Terminal 2",
  ]);
});
