import { afterEach, expect, spyOn, test } from "bun:test";
import type { TerminalOutput } from "@veynode/protocol";
import { existsSync, mkdtempSync, rmdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Terminal } from "./terminal";

const running: Terminal[] = [];
afterEach(() => running.splice(0).forEach((terminal) => terminal.end()));

function start(
  onEnd = () => {},
  command = ["/bin/sh"],
  shortest?: number,
  folder = tmpdir(),
  onTitle?: (title: string) => void,
  titleMs?: number,
) {
  const terminal = new Terminal(folder, onEnd, command, shortest, onTitle, titleMs);
  running.push(terminal);
  return terminal;
}

/** A page that shows it, and deals with what it gets at once unless it is `slow`. */
function page(terminal: Terminal, { after = 0, cols = 80, rows = 24, slow = false } = {}) {
  const got: TerminalOutput[] = [];
  let heard = () => {};
  const watching = terminal.watch(after, { cols, rows }, (output) => {
    got.push({ ...output, bytes: output.bytes.slice() });
    if (!slow && output.bytes.length > 0) queueMicrotask(() => watching.ack(output.bytes.length));
    heard();
  });
  const text = () => Buffer.concat(got.map(({ bytes }) => bytes)).toString();
  return {
    ...watching,
    got,
    text,
    type: (words: string) => watching.type(new TextEncoder().encode(words)),
    async until(holds: () => boolean) {
      while (!holds()) await new Promise<void>((resolve) => (heard = resolve));
    },
  };
}

test("a page that comes back goes on where it was, and a new one sees what there was", async () => {
  const terminal = start();
  const first = page(terminal);
  first.type("echo o''ne\n");
  await first.until(() => first.text().includes("one"));
  first.leave();
  const between = page(terminal);
  between.type("echo t''wo\n");
  await between.until(() => between.text().includes("two"));
  const back = page(terminal, { after: first.got.at(-1)!.position });
  await back.until(() => back.text().includes("two"));
  expect(back.text()).not.toContain("\x1bc");
  expect(back.text()).not.toContain("one");
  const other = page(terminal);
  await other.until(() => other.text().includes("two"));
  expect(other.text().startsWith("\x1bc")).toBe(true);
  expect(other.text()).toContain("one");
  // Its programs had their answers when that was printed.
  expect(other.got.some(({ answers }) => answers)).toBe(false);
});

test("a page gets what was printed with the size it was printed in, and the size of now at the end", async () => {
  const terminal = start();
  const first = page(terminal, { cols: 40 });
  first.type("echo nar''row\n");
  await first.until(() => first.text().includes("narrow"));
  first.resize({ cols: 90, rows: 24 });
  first.type("echo wi''de\n");
  await first.until(() => first.text().includes("wide"));
  first.resize({ cols: 100, rows: 24 });
  const other = page(terminal, { cols: 100 });
  await other.until(() => other.got.at(-1)!.cols === 100);
  const sizeOf = (word: string) => other.got.find(({ bytes }) => Buffer.from(bytes).includes(word))!.cols;
  expect([sizeOf("narrow"), sizeOf("wide")]).toEqual([40, 90]);
});

test("it is as large as where it was typed in last, and that page alone answers its programs", async () => {
  const terminal = start();
  const wide = page(terminal, { cols: 120, rows: 40 });
  const phone = page(terminal, { cols: 45, rows: 30 });
  expect(phone.got.at(-1)).toMatchObject({ cols: 120, rows: 40 });
  wide.type("stty size\n");
  await wide.until(() => wide.text().includes("40 120"));
  phone.type("stty size\n");
  await phone.until(() => phone.text().includes("30 45"));
  await wide.until(() => wide.text().includes("30 45"));
  expect(wide.got.at(-1)).toMatchObject({ cols: 45, rows: 30, answers: false });
  expect(phone.got.at(-1)).toMatchObject({ answers: true });
  phone.leave();
  expect(wide.got.at(-1)).toMatchObject({ cols: 120, rows: 40, answers: true });
  const same = page(terminal, { cols: 120, rows: 40 });
  expect(same.got.at(-1)).toMatchObject({ answers: false });
  same.type(" ");
  // Of one size, they still hear which of them it is.
  expect([wide, same].map(({ got }) => got.findLast(({ bytes }) => bytes.length === 0)?.answers)).toEqual([
    false,
    true,
  ]);
});

test("a slow page is not flooded, and then sees the end", async () => {
  const terminal = start();
  const fast = page(terminal);
  const slow = page(terminal, { slow: true });
  fast.type("head -c 3000000 /dev/zero | tr '\\0' 'x' | fold -w 99; echo do''ne\n");
  await fast.until(() => fast.text().includes("done"));
  const sent = slow.got.reduce((sum, { bytes }) => sum + bytes.length, 0);
  expect(sent).toBeLessThan(400_000);
  slow.ack(sent);
  await slow.until(() => slow.text().includes("\x1bc") && slow.got.length > 3);
  expect(slow.got.at(-1)!.position).toBeGreaterThan(fast.got.at(-1)!.position - 1_100_000);
});

test("a full-screen program draws again for a page that missed the start of its picture", async () => {
  const terminal = start(() => {}, [
    "/bin/sh",
    "-c",
    `trap 'echo drawn' WINCH; printf '\\033[?1049h'
    head -c 3000000 /dev/zero | tr '\\0' x | fold -w 99; echo done; while :; do sleep 0.05; done`,
  ]);
  const first = page(terminal);
  await first.until(() => first.text().includes("done"));
  expect(first.text()).not.toContain("drawn");
  const late = page(terminal);
  await late.until(() => late.text().includes("drawn"));
  expect(late.text().startsWith("\x1bc\x1b[?1049h")).toBe(true);
});

test("a shell that ends at once says so, and another starts when it is asked for", async () => {
  let ended = () => {};
  const over = new Promise<void>((resolve) => (ended = resolve));
  const terminal = start(() => ended());
  const watcher = page(terminal);
  watcher.type("echo o''ld; exit\n");
  await over;
  await watcher.until(() => watcher.text().includes("old"));
  terminal.restart();
  watcher.type("echo n''ew\n");
  await watcher.until(() => watcher.text().includes("new"));
  const last = watcher.text().split("\x1bc").at(-1)!;
  expect(last).toContain("new");
  expect(last).not.toContain("old");
});

test("a shell starts in the home folder when its own is gone", async () => {
  const folder = mkdtempSync(join(tmpdir(), "veynode-gone-"));
  rmdirSync(folder);
  const watcher = page(start(undefined, ["/bin/sh", "-c", 'cd; echo "$OLDPWD=$PWD"; read line'], undefined, folder));
  await watcher.until(() => watcher.text().includes("\n"));
  const [before, home] = watcher.text().replace("\x1bc", "").trim().split("=");
  expect(before).toBe(home!);
});

test("when a shell ends another starts by itself, for the page that shows it or the next one", async () => {
  let ends = 0;
  const terminal = start(() => ends++, ["/bin/sh", "-c", "echo pid=$$; read line"], 0);
  const pidIn = (text: string) => Number([...text.matchAll(/pid=(\d+)\r/g)].at(-1)?.[1] ?? 0);
  const first = page(terminal);
  await first.until(() => pidIn(first.text()) > 0);
  const one = pidIn(first.text());
  first.type("\n");
  await first.until(() => pidIn(first.text()) !== one);
  const two = pidIn(first.text());
  first.leave();
  process.kill(two, "SIGKILL");
  const next = page(terminal);
  await next.until(() => ![0, two].includes(pidIn(next.text())));
  expect(ends).toBe(0);
});

test("a secret is typed only for what asked for it, and is not read again", async () => {
  const program = `printf 'Name: '; read name; stty -echo; printf 'Password: '; read secret; stty echo; echo "got $secret"; cat`;
  const terminal = start(undefined, ["/bin/sh", "-c", program]);
  const shown = page(terminal);
  await shown.until(() => shown.text().includes("Name: "));
  expect(terminal.asksAt).toBeUndefined();
  shown.type("me\n");
  await shown.until(() => shown.text().includes("Password: "));
  const askedAt = terminal.asksAt!;
  expect(askedAt).toBeNumber();
  expect(terminal.enter("made-up", askedAt - 1)).toBe(false);
  expect(terminal.enter("made-up", askedAt)).toBe(true);
  await shown.until(() => shown.text().includes("got made-up"));
  expect(terminal.enter("made-up", askedAt)).toBe(false);
  expect(terminal.read()).toContain("got [hidden]");
  expect(terminal.read()).not.toContain("made-up");
});

test("a shell or an editor that prints itself what is typed does not ask for a secret, but sudo with its stars does", async () => {
  const ask = async (prompt: string) => {
    const terminal = start(undefined, ["/bin/sh", "-c", `stty -echo -icanon; printf '${prompt}'; cat >/dev/null`]);
    const shown = page(terminal);
    await shown.until(() => shown.text().includes(prompt));
    return terminal.asksAt;
  };
  expect(await ask("$ ")).toBeUndefined();
  expect(await ask("[sudo] password for me: ")).toBeNumber();
});

test("OSC titles are reported, throttled to the last one, cleaned of secrets, and cleared when a new shell starts", async () => {
  const titles: string[] = [];
  let heard = () => {};
  const terminal = start(
    () => {},
    ["/bin/sh"],
    0,
    tmpdir(),
    (title) => {
      titles.push(title);
      heard();
    },
    200,
  );
  const untilTitle = async (expected: string) => {
    while (titles.at(-1) !== expected) await new Promise<void>((resolve) => (heard = resolve));
  };
  const shown = page(terminal);
  shown.type("printf '\\033]0;🏃 Determine next development steps\\007'\n");
  await untilTitle("🏃 Determine next development steps");
  expect(terminal.title).toBe("🏃 Determine next development steps");
  // Rapid spinner updates within the throttle window coalesce and still deliver the last one.
  const before = titles.length;
  shown.type(
    "for i in 1 2 3 4 5; do printf '\\033]2;frame %d\\007' \"$i\"; sleep 0.01; done; printf '\\033]2;✅ Done\\033\\\\'\n",
  );
  await untilTitle("✅ Done");
  expect(titles.length - before).toBeLessThanOrEqual(2);
  expect(titles.at(-1)).toBe("✅ Done");
  // Secrets entered via `enter` are scrubbed from OSC titles as well.
  shown.type("stty -echo; printf 'Password: '; read secret; stty echo; printf '\\033]2;using %s\\007' \"$secret\"\n");
  await shown.until(() => shown.text().includes("Password: "));
  expect(terminal.enter("top-secret", terminal.asksAt!)).toBe(true);
  await untilTitle("using [hidden]");
  // Exiting starts a fresh shell and clears the old shell's title.
  shown.type("exit\n");
  await untilTitle("");
  expect(terminal.title).toBe("");
});

test("a terminal has no marks of the Claude Code session the node was started from", async () => {
  const before = process.env.CLAUDE_CODE_ENTRYPOINT;
  process.env.CLAUDE_CODE_ENTRYPOINT = "sdk-ts";
  try {
    const terminal = start();
    const only = page(terminal);
    only.type('echo "is:${CLAUDE_CODE_ENTRYPOINT-none}:"\n');
    await only.until(() => /is:(none|sdk-ts):/.test(only.text()));
    expect(only.text()).toContain("is:none:");
  } finally {
    if (before === undefined) delete process.env.CLAUDE_CODE_ENTRYPOINT;
    else process.env.CLAUDE_CODE_ENTRYPOINT = before;
  }
});

/** A terminal where commands run, as an agent has it. */
function forCommands(command: string, terminal = start()) {
  const run = (words: string) =>
    terminal.run({ command: ["/bin/sh", "-c", words], shown: words, cwd: tmpdir(), env: process.env });
  const until = async (holds: () => boolean) => {
    while (!holds()) await Bun.sleep(10);
  };
  run(command);
  return { terminal, run, until, isOver: () => until(() => terminal.ran()!.isOver) };
}

test("a command says what it printed and how it ended, and the next one runs below it", async () => {
  const { terminal, run, isOver } = forCommands("echo o''ne; printf '\\033[?25l'; exit 3");
  expect(() => run("echo no")).toThrow("Something runs");
  await isOver();
  expect(terminal.ran(0)).toMatchObject({ isOver: true, code: 3, isCut: false });
  expect(terminal.ran(0)!.output).toStartWith("one\r\n");
  run("echo t''wo");
  await isOver();
  expect(terminal.ran(0)).toMatchObject({ code: 0, output: "two\r\n" });
  // What the first one hid is there again before the second begins.
  const all = terminal.read();
  expect(all.indexOf("\x1b[?25h")).toBeGreaterThan(all.indexOf("\x1b[?25l"));
  expect(all.indexOf("one")).toBeLessThan(all.indexOf("two"));
});

test("what a command leaves in the background does not keep it from being over", async () => {
  const { terminal, isOver } = forCommands("sleep 60 & echo here");
  await isOver();
  expect(terminal.ran(0)).toMatchObject({ code: 0, output: "here\r\n" });
});

test("an agent can answer its command and interrupt it", async () => {
  const { terminal, run, until, isOver } = forCommands("printf 'Go on? '; read a; echo got $a");
  await until(() => terminal.ran(0)!.output!.includes("Go on?"));
  expect(terminal.typeIn("y\r")).toBe("typed");
  await isOver();
  expect(terminal.ran(0)!.output).toContain("got y");
  expect(terminal.typeIn("y\r")).toBe("over");
  run("echo now; sleep 60");
  await until(() => terminal.ran(0)!.output!.includes("now"));
  terminal.typeIn("\x03");
  await isOver();
  expect(terminal.ran()!.code).not.toBe(0);
});

test("an agent types neither a secret nor anything after one was given, but can interrupt", async () => {
  const { terminal, until, isOver } = forCommands(
    "stty -echo; printf 'Password: '; read a; stty echo; echo in; read b",
  );
  await until(() => terminal.ran()!.askedAt !== undefined);
  expect(terminal.typeIn("guess\r")).toBe("secret");
  terminal.enter("hunter2", terminal.ran()!.askedAt!);
  await until(() => terminal.ran(0)!.output!.includes("in"));
  expect(terminal.typeIn("rm\r")).toBe("secret");
  expect(terminal.typeIn("\x03")).toBe("typed");
  await isOver();
});

test("a page that shows the terminal of an agent starts no shell in it", async () => {
  const { terminal, isOver } = forCommands("echo o''ne");
  await isOver();
  const only = page(terminal);
  await only.until(() => only.text().includes("one"));
  terminal.restart();
  expect(terminal.running).toBe(false);
});

test("a command does not begin before its end would be seen: until then that would stop all terminals", async () => {
  const folder = mkdtempSync(join(tmpdir(), "veynode-begun-"));
  const mark = join(folder, "begun");
  const { spawn } = Bun;
  const hasBegun: boolean[] = [];
  const spied = spyOn(Bun, "spawn").mockImplementation(((...args: Parameters<typeof spawn>) => {
    const child = spawn(...args);
    Bun.sleepSync(100);
    hasBegun.push(existsSync(mark));
    return child;
  }) as typeof spawn);
  try {
    const { isOver } = forCommands(`touch ${mark}`);
    await isOver();
  } finally {
    spied.mockRestore();
  }
  expect([...hasBegun, existsSync(mark)]).toEqual([false, true]);
  rmSync(folder, { recursive: true });
});
