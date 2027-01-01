import { expect, test } from "bun:test";

import type { Bench } from "../bench";
import { CommandsForOthers } from "./commands-for-others";
import type { Terminals } from "./terminals";

function setup() {
  const closed: string[][] = [];
  const typed: string[] = [];
  let [isOpen, isOver] = [true, false];
  const own = [
    { id: "t1", title: "Agent on Mac", chat: "a" },
    { id: "t2", title: "Agent on Mac 2", chat: "b" },
  ];
  const terminals = {
    own: (chat: string) => own.filter((one) => one.chat === chat),
    get: () => ({
      ran: async () => ({ from: 0, end: 0, isOver, output: "", isCut: false }),
      typeIn: async (text: string) => typed.push(text),
    }),
  } as unknown as Terminals;
  const person = { id: "mine", kind: "terminal", title: "Terminal", ended: false };
  const bench = {
    state: { tabs: [person, ...own.map((one) => ({ ...one, kind: "terminal", ended: false, runs: true }))] },
    close: (ids: string[]) => closed.push(ids),
  } as unknown as Bench;
  const commands = new CommandsForOthers<string>({ bench, terminals, isOpen: () => isOpen, onWork: () => {} });
  const use = (sessionId: string, terminal: string) =>
    commands.use("line", { sessionId, terminal, ms: 60_000, call: "1" }, "Mac");
  return {
    ...{ commands, closed, typed, use },
    shut: () => void (isOpen = false),
    end: () => void (isOver = true),
  };
}

test("nothing is run or read while the person does not let agents elsewhere do it", async () => {
  const { commands, use, shut } = setup();
  shut();
  await expect(commands.start({ sessionId: "a", command: "ls" }, "Mac")).rejects.toThrow("does not let agents");
  await expect(use("a", "t1")).rejects.toThrow("does not let agents");
});

test("a chat reaches only its own terminals, and never the person's", async () => {
  const { commands, closed, use } = setup();
  for (const terminal of ["t2", "mine"]) {
    await expect(use("a", terminal)).rejects.toThrow("no terminal of yours");
    commands.end("a", terminal);
  }
  expect(closed).toEqual([]);
  commands.end("a", "t1");
  commands.endAll();
  expect(closed).toEqual([["t1"], ["t1", "t2"]]);
});

test("a cancel interrupts the command, but a lost connection leaves it alone", async () => {
  const { commands, typed, use, end } = setup();
  const stopped = use("a", "t1");
  commands.cancel("line", "1");
  await expect(stopped).rejects.toThrow("stopped");
  expect(typed).toEqual(["\x03"]);
  const going = use("a", "t1");
  commands.left("line");
  commands.cancel("line", "1");
  end();
  await going;
  expect(typed).toHaveLength(1);
});
