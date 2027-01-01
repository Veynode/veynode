import type { CommandSaid } from "@veynode/protocol";
import { beforeEach, expect, test } from "bun:test";

import { CommandTools } from "./command-tool";
import type { OtherComputer } from "./other-computer";
import { type Calling, runTool } from "./tool";

let [isBypassed, isAuto, onlyReads, isOpen] = [false, false, false, false];
/** What was done, and where. */
let did: string[];
let asked: { title: string; text: string; options: string[]; answer: (chosen?: string) => void }[];
let said: Partial<CommandSaid>;
let tools: CommandTools;

const on = (where: string) => ({
  start: async (command: string) => {
    did.push(`${where}: ${command}`);
    return { terminal: "t1", title: "Terminal" };
  },
  use: async (terminal: string, { text, key }: { text?: string; key?: string }) => {
    if (text !== undefined || key !== undefined) did.push(`${where} typed ${text ?? key}`);
    return { terminal, title: "Terminal", state: "over" as const, code: 0, output: "fine", ...said };
  },
});

beforeEach(() => {
  [isBypassed, isAuto, onlyReads, isOpen, did, asked, said] = [false, false, false, false, [], [], {}];
  const mini = {
    ...{ id: "far", name: "Mini" },
    commands: { isOpen: async () => isOpen, open: async () => void (isOpen = true), of: () => on("Mini") },
  } as unknown as OtherComputer;
  tools = new CommandTools({
    sessionId: "a",
    own: on("here") as never,
    files: { own: {} as never, device: () => "near", folder: "/p" },
    others: () => [mini],
    ask: async (title, text, options, signal, does) => {
      const chosen = await new Promise<string | undefined>((answer) => {
        asked.push({ title, text, options: options.map(({ optionId }) => optionId), answer });
        signal?.addEventListener("abort", () => answer(undefined));
      });
      if (chosen === "once") await does?.(() => {});
      return chosen;
    },
    isBypassed: () => isBypassed,
    isAuto: () => isAuto,
    onlyReads: () => onlyReads,
    onStarted: () => {},
    onAllowed: () => {},
  });
});

const call = async (name: string, args: Record<string, unknown>, calling?: Calling) => {
  const { content } = await runTool(tools.tools(), name, args, calling);
  return content.map((part) => (part.type === "text" ? part.text : part.type)).join("\n");
};
const run = (command: string, computer?: string) => call("run_in_terminal", { command, ...(computer && { computer }) });
const question = async () => {
  while (asked.length === 0) await new Promise(setImmediate);
  return asked.shift()!;
};

test("a command here is asked about with all of it, and runs only after a yes", async () => {
  const first = run("echo ```; rm -rf build");
  const { text, answer } = await question();
  // No fence in it ends the one around it.
  expect(text).toBe("````sh\necho ```; rm -rf build\n````");
  expect(did).toEqual([]);
  answer("once");
  expect(await first).toContain("exit code 0");
  expect(did).toEqual(["here: echo ```; rm -rf build"]);
  const second = run("ls");
  (await question()).answer("no");
  await expect(second).resolves.not.toContain("exit code");
  expect(did).toHaveLength(1);
});

test("another computer is opened by the person first, also where the agent is asked nothing else", async () => {
  isBypassed = true;
  const ran = run("uptime", "mini");
  const { title, answer } = await question();
  expect(title).toBe("Let agents run commands on Mini");
  expect(did).toEqual([]);
  answer("once");
  await ran;
  expect(did).toEqual(["Mini: uptime"]);
  await run("df", "Mini");
  expect(asked).toEqual([]);
});

test("the agent's own check passes a command here, but never one on another computer", async () => {
  [isAuto, isOpen] = [true, true];
  await run("ls");
  const far = run("ls", "Mini");
  const { title, text, answer } = await question();
  expect([title, text]).toEqual(["Run a command on Mini", "On Mini:\n\n```sh\nls\n```"]);
  answer("once");
  await far;
  expect(did).toEqual(["here: ls", "Mini: ls"]);
});

test("a chat that only reads runs and types nothing, but may wait and interrupt", async () => {
  [onlyReads, isBypassed] = [true, true];
  await run("ls");
  await call("use_terminal", { terminal: "t1", text: "y" });
  expect(did).toEqual([]);
  await call("use_terminal", { terminal: "t1" });
  await call("use_terminal", { terminal: "t1", key: "ctrl_c" });
  expect(did).toEqual(["here typed ctrl_c"]);
  expect(asked).toEqual([]);
});

test("a stop ends the question, and nothing runs", async () => {
  const ran = run("ls");
  await question();
  tools.stop();
  await ran;
  expect(did).toEqual([]);
});

test("for a secret the agent is sent to ask_secret here, and to the person elsewhere", async () => {
  [isBypassed, isOpen, said] = [true, true, { state: "secret", code: undefined, output: "Password:" }];
  expect(await run("sudo ls")).toContain("Call ask_secret with `tab` t1");
  const far = await run("sudo ls", "Mini");
  expect(far).toContain("Only the person can type it");
  expect(far).not.toContain("ask_secret");
});
