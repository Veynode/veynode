/**
 * The web app and a real node, apart from the person's own, in one temporary folder that goes at the end: also the home
 * folder the node sees is in there. Only the agents are not real: see trial-agent.ts. The commands are in trial.ts.
 */
import { mkdirSync, openSync, rmSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { join, resolve } from "node:path";

import { connectTo, type Link, tell, type Told, toldOf, touchedAt, until, writeTo } from "./trial-link";

const ROOT = resolve(import.meta.dir, "..");
/** One that was left behind ends by itself, so long after the last command for it. */
const IDLE_MS = 3 * 3600_000;
/** More requests at once are refused. */
const AT_ONCE = 24;

type Place = { folder: string; home: string; bin: string };

/** The project, what the person wrote, and what became of the chat. One message after the other, each once the last is done. */
const CHATS: { project: string; title: string; says: string[]; after?: "pin" | "archive" | "later" }[] = [
  { project: "shop", title: "Everything at once", says: ["/think\n/tools\n/todo\n/text", "Thanks"], after: "pin" },
  { project: "shop", title: "Waits for a permission", says: ["Push it, please\n/permission"] },
  { project: "shop", title: "Waits for an answer", says: ["/question"] },
  { project: "shop", title: "Waits with a plan", says: ["/plan"] },
  { project: "shop", title: "Works on and on", says: ["/work"] },
  { project: "shop", title: "Goes on in the background", says: ["/tasks"] },
  { project: "shop", title: "A subagent", says: ["/subagent"] },
  { project: "shop", title: "A test that fails", says: ["/fail"] },
  { project: "notes", title: "Limit reached", says: ["/limit"] },
  { project: "notes", title: "Not signed in", says: ["/signedout"] },
  { project: "notes", title: "No connection", says: ["/offline"] },
  { project: "notes", title: "The agent ended", says: ["/crash"] },
  { project: "notes", title: "Asks for a secret", says: ["/secret"] },
  { project: "notes", title: "To be done by hand", says: ["/handover"] },
  { project: "notes", title: "Very long", says: ["/huge", "/usage 92"] },
  { project: "notes", title: "Something for later", says: ["/text"], after: "later" },
  { project: "notes", title: "Put away", says: ["/text"], after: "archive" },
];

const write = (path: string, text: string, mode = 0o644) => {
  mkdirSync(resolve(path, ".."), { recursive: true });
  writeFileSync(path, text, { mode });
};

const answers = (port: number) =>
  new Promise<boolean>((done) => {
    const socket = connect(port, "127.0.0.1", () => (socket.destroy(), done(true)));
    socket.on("error", () => done(false));
  });

/** As `VEYNODE_DEV`, which moves all ports of the node and the web app: from the end, since people begin at 1. */
async function freeNumber(): Promise<number> {
  for (let n = 9; n > 0; n--) {
    const taken = await Promise.all([5330 + n, 11422 + 100 * n, 11432 + 100 * n].map(answers));
    if (!taken.includes(true)) return n;
  }
  throw new Error("All of 1 to 9 are in use: stop another `bun run trial`");
}

function makeProjects({ home }: Place): void {
  const shop = join(home, "shop");
  write(join(shop, "package.json"), `${JSON.stringify({ name: "shop", scripts: { test: "bun test" } }, null, 2)}\n`);
  write(join(shop, "README.md"), "# Shop\n\nA small shop, to try things with.\n");
  write(
    join(shop, "src/cart.ts"),
    "export const TAX = 0.1;\n\nexport type Item = { price: number; count: number };\n\nexport const totalOf = (items: Item[]) =>\n  items.reduce((sum, { price, count }) => sum + price * count, 0) * (1 + TAX);\n",
  );
  const checkout = (line: string) =>
    `import { type Item, totalOf } from "./cart";\n\nexport const checkout = (items: Item[]) => ${line};\n`;
  write(join(shop, "src/checkout.ts"), checkout("totalOf(items) * 1.1"));
  const git = (...args: string[]) => {
    const env = { ...process.env, HOME: home, GIT_CONFIG_NOSYSTEM: "1" };
    const { success, stderr } = Bun.spawnSync(["git", "-C", shop, ...args], { env });
    if (!success) throw new Error(`git ${args[0]}: ${stderr.toString()}`);
  };
  write(
    join(home, ".gitconfig"),
    "[user]\n\tname = Trial\n\temail = trial@example.com\n[init]\n\tdefaultBranch = main\n",
  );
  git("init");
  git("add", ".");
  git("commit", "-m", "Begin the shop");
  git("switch", "-c", "fix-tax");
  // Something for Git to show.
  write(join(shop, "src/checkout.ts"), checkout("totalOf(items)"));
  write(join(shop, "src/cart.test.ts"), 'import { test } from "bun:test";\n\ntest.todo("adds the tax once");\n');
  write(join(home, "notes/ideas.md"), "# Ideas\n\n- Show the tax in the cart\n- Gift cards\n");
}

/** The real agents are found in usual places too, and Claude Code's sign-in in the keychain: these come first, and are signed out. */
function makeStandIns({ home, bin }: Place): void {
  const standIn = (name: string, version: string, signedOut: string) =>
    write(
      join(bin, name),
      `#!/bin/sh\ncase "$*" in\n  *--version*) echo '${version}' ;;\n  *status*) echo '${signedOut}'; exit 1 ;;\n  *) echo 'Not in a trial' >&2; exit 1 ;;\nesac\n`,
      0o755,
    );
  standIn("claude", "99.0.0 (Claude Code)", '{"loggedIn": false}');
  standIn("codex", "codex-cli 99.0.0", "Not logged in");
  standIn("opencode", "99.0.0", "");
  standIn("agy", "99.0.0", "");
  // The node asks a login shell for the variables, and that puts the system's folders first.
  const first = `export PATH='${bin}':"$PATH"\n`;
  for (const file of [".zprofile", ".zshrc", ".bash_profile", ".bashrc", ".profile"]) write(join(home, file), first);
}

/**
 * A browser on a Mac keeps its key in the keychain of the home folder. Where there is none the system asks the person for
 * one, and the browser's first page waits for that, often for good.
 */
function makeKeychain({ home }: Place): void {
  if (process.platform !== "darwin") return;
  const keychain = join(home, "Library/Keychains/login.keychain-db");
  mkdirSync(resolve(keychain, ".."), { recursive: true });
  const security = (...args: string[]) => {
    const { success, stderr } = Bun.spawnSync(["security", ...args, keychain], { env: { ...process.env, HOME: home } });
    if (!success) throw new Error(`security ${args[0]}: ${stderr.toString()}`);
  };
  security("create-keychain", "-p", "trial");
  // Without a time after which it locks itself.
  security("set-keychain-settings");
}

function makeNodeHome({ folder }: Place, number: number): void {
  const data = join(folder, "veynode", `node-dev${number}`);
  const command = `'${process.execPath}' '${join(ROOT, "scripts/trial-agent.ts")}'`;
  const agents = { trial: { name: "Trial", program: { command, env: {} } } };
  write(join(data, "agents.json"), JSON.stringify(agents), 0o600);
  // Nothing of this computer's own changes: no icons, no new versions, and it may fall asleep.
  const quiet = { taskbar: false, trayIcon: false, folderMenu: false, windowShots: false, computerUse: false };
  const config = { name: "Trial", autoUpdate: false, gitAutoUpdate: false, preventSleep: "never", ...quiet };
  write(join(data, "config.json"), JSON.stringify(config));
}

/** The node's environment: the person's, without what leads to their own folders, agents and keys. */
function environment({ folder, home, bin }: Place, number: number): Record<string, string | undefined> {
  const own = /^(CLAUDE|CODEX|ANTHROPIC|OPENAI|GEMINI|GOOGLE|OPENCODE|VEYNODE|XDG_)|(_TOKEN|_KEY|_SECRET)$/;
  return {
    ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !own.test(name))),
    ...{ HOME: home, VEYNODE_HOME: join(folder, "veynode"), VEYNODE_DEV: String(number) },
    PATH: `${bin}:${process.env.PATH}`,
  };
}

function start(place: Place, name: "node" | "web", command: string[], env: Record<string, string | undefined>) {
  // Added to: what the last node said as it ended is needed too.
  const log = openSync(join(place.folder, `${name}.log`), "a");
  return Bun.spawn(command, { cwd: join(ROOT, "apps", name), env, stdin: "ignore", stdout: log, stderr: log });
}

async function makeChats({ home }: Place, { ask }: Link): Promise<Told["chats"]> {
  const made: Told["chats"] = [];
  // One after the other, the first last: the list has the newest at the top.
  for (const { project, title, says, after } of CHATS.toReversed()) {
    const { id: sessionId } = await ask<{ id: string }>("session/create", {
      ...{ agent: "trial", cwd: join(home, project), config: {} },
    });
    await ask("session/rename", { sessionId, title });
    // Written at once: the node has those that come later wait for their turn.
    for (const words of says) await writeTo(ask, sessionId, words);
    if (after === "pin") await ask("session/pin", { sessionId, pinned: true });
    if (after === "later")
      await ask("session/send_later", {
        ...{ sessionId, prompt: [{ type: "text", text: "Is it still right?" }], id: crypto.randomUUID() },
        at: Date.now() + 24 * 3600_000,
      });
    made.unshift({ id: sessionId, title, says: says.at(-1)! });
    // One that works cannot be put away.
    if (after === "archive")
      await until(
        () =>
          ask("session/archive", { sessionId, archived: true }).then(
            () => true,
            () => false,
          ),
        "The chat that is put away",
      );
  }
  return made;
}

/** Vite makes each file when it is first asked for, and a page would show only the logo for as long. */
async function warm(address: string): Promise<void> {
  const seen = new Set<string>();
  const find = (text: string) => {
    for (const [, path] of text.matchAll(/(?:from|import|src=)\s*\(?\s*["'](\/[^"']+)["']/g)) seen.add(path!);
  };
  find(await (await fetch(`${address}/new`, { headers: { accept: "text/html" } })).text());
  // A set goes on to what is added meanwhile, but a worker that finds nothing ends: so round by round.
  for (let done = 0; done < seen.size;) {
    const round = [...seen].slice(done);
    done = seen.size;
    const next = round.values();
    const work = async () => {
      for (const path of next) {
        const text = await (await fetch(address + path)).text();
        if (!path.includes("/node_modules/")) find(text);
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, work));
  }
}

/** Runs until a signal ends it. `isEmpty`: as on the first day, without chats. */
export async function run(folder: string, isEmpty: boolean, onReady: (told: Told) => void): Promise<void> {
  const place = { folder, home: join(folder, "home"), bin: join(folder, "bin") };
  const number = await freeNumber();
  const address = `http://127.0.0.1:${5330 + number}`;
  makeProjects(place);
  makeStandIns(place);
  makeKeychain(place);
  makeNodeHome(place, number);

  // Without `watch.ts`, as `bun run dev` has it: each start anew would come in the middle of what somebody tries.
  const startNode = () => start(place, "node", [process.execPath, "src/main.ts", "--dev"], environment(place, number));
  let node = startNode();
  // The lock lets only one run in a checkout: several of these do, and beside the `bun run dev` of the person.
  const web = start(place, "web", [process.execPath, "run", "dev", "--bypass-lock"], {
    ...process.env,
    VEYNODE_DEV: String(number),
  });
  const isUp = (port: number) => async () => {
    if (node.exitCode !== null || web.exitCode !== null) throw new Error("It ended at once");
    return answers(port);
  };

  let isOver = false;
  let restarting: Promise<void> | undefined;
  const ended = Promise.withResolvers<void>();
  const end = async () => {
    if (isOver) return;
    isOver = true;
    node.kill("SIGTERM");
    web.kill("SIGTERM");
    await Promise.all([node.exited, web.exited]);
    // Terminals and agents run apart from the node, and end by themselves once the folder is gone.
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    ended.resolve();
  };
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => void end());
  /** Without `isOver` and a start anew, a program that ends is a fault. */
  const watch = (program: Bun.Subprocess, name: string) =>
    void program.exited.then((code) => {
      if (!isOver && !restarting) ended.reject(new Error(`The ${name} ended with ${code}: see its log in ${folder}`));
    });
  watch(web, "web app");
  watch(node, "node");

  try {
    await until(isUp(11422 + 100 * number), "The node");
    await until(isUp(5330 + number), "The web app");
    const link = await connectTo(address);
    const [chats] = await Promise.all([isEmpty ? [] : makeChats(place, link), warm(address)]);
    link.close();
    const told: Told = { root: ROOT, pid: process.pid, address, folder, starts: 1, chats };
    tell(told);
    onReady(told);
  } catch (error) {
    if (isOver) return;
    isOver = true;
    node.kill("SIGTERM");
    web.kill("SIGTERM");
    throw error;
  }

  const restart = async () => {
    const before = await connectTo(address);
    const wasFailed = new Set(before.sessions().flatMap(({ id, failed }) => (failed ? id : [])));
    before.close();
    // Not `node.kill`: on a Mac Bun sends the number that this signal has on Linux, and that ends the node at once.
    process.kill(node.pid, "SIGUSR2");
    await node.exited;
    node = startNode();
    await until(isUp(11422 + 100 * number), "The node");
    const link = await connectTo(address);
    const told = toldOf(folder)!;
    // What one of Veynode's own tools waits for ends with the node: it is asked again.
    for (const { id, failed } of link.sessions()) {
      const says = told.chats.find((chat) => chat.id === id)?.says;
      if (failed && !wasFailed.has(id) && says) await writeTo(link.ask, id, says);
    }
    link.close();
    tell({ ...told, starts: told.starts + 1 });
  };
  process.on("SIGUSR2", () => {
    restarting ??= restart()
      .then(() => {
        restarting = undefined;
        watch(node, "node");
      })
      .catch((error: Error) => ended.reject(error));
  });
  const idle = setInterval(() => {
    if (Date.now() - touchedAt(folder) > IDLE_MS) void end();
  }, 60_000);
  await ended.promise.finally(() => clearInterval(idle));
}
