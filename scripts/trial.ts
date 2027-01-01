/** `bun run trial`: the real node and web app with a scripted agent, for trying the interface. What it can do: HELP. */
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

import { connectTo, tell, type Told, toldOf, touchedAt, until, writeTo } from "./trial-link";
import { run } from "./trial-run";

const HELP = `bun run trial                    runs one here until Ctrl+C
bun run trial start              starts one in the background, and says when it is ready
bun run trial play "/permission" a new chat in which this is written, and its address; starts a trial if none runs
bun run trial play /             what there is to play
bun run trial list               those that run, also of other sessions
bun run trial restart            starts its node again, for changed code: chats, addresses and agents at work stay
bun run trial end                ends it and removes all

--empty          for the first two: as on a new computer, without chats
--on 5339        for the last three: which one, when several run. Otherwise \`play\` takes the one used last`;

const ROOT = resolve(import.meta.dir, "..");
/** So long \`play\` waits until the chat asks something or is done. */
const PLAY_MS = 5_000;
/** One without an address that is younger still starts. */
const STARTING_MS = 30_000;

/** Short, and not in `TMPDIR`: the path of a socket has at most 104 characters on a Mac. */
const TEMP = realpathSync("/tmp");
const PREFIX = "veynode-trial-";

const isAlive = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

/** Those of this checkout that run, the one used last first. */
const running = (): Told[] =>
  readdirSync(TEMP)
    .filter((name) => name.startsWith(PREFIX))
    .flatMap((name) => toldOf(join(TEMP, name)) ?? [])
    .filter(({ root, pid }) => root === ROOT && isAlive(pid))
    .toSorted((a, b) => touchedAt(b.folder) - touchedAt(a.folder));

const sinceOf = ({ folder }: Told) => statSync(join(folder, "home")).birthtime.toTimeString().slice(0, 5);

/** Another command may have begun one a moment ago. */
async function waitForStarting(): Promise<void> {
  const folders = readdirSync(TEMP)
    .filter((name) => name.startsWith(PREFIX))
    .map((name) => join(TEMP, name))
    .filter((folder) => !toldOf(folder) && Date.now() - statSync(folder).birthtimeMs < STARTING_MS);
  for (const folder of folders)
    await until(() => toldOf(folder) !== undefined || !existsSync(folder), "The trial that is starting");
}

function theOne(on: string | undefined): Told {
  const all = running();
  const [one, another] = on ? all.filter(({ address }) => address.endsWith(`:${on}`)) : all;
  const these = all.map(({ address }) => address).join(", ") || "none";
  if (!one) throw new Error(`No such trial. Running: ${these}`);
  // It may be that of another session.
  if (another) throw new Error(`Which one? Add --on with its port. Running: ${these}`);
  return one;
}

const sayReady = ({ address, folder, chats }: Told) => {
  console.log(address);
  for (const { id, title } of chats) console.log(`${address}/s/${id}  ${title}`);
  console.log(`In any chat "/" lists what its agent can play. Logs: ${folder}`);
};

async function start(isEmpty: boolean): Promise<Told> {
  const folder = mkdtempSync(join(TEMP, PREFIX));
  const log = join(folder, "trial.log");
  const command = [process.execPath, import.meta.path, "run", folder, ...(isEmpty ? ["--empty"] : [])];
  const child = Bun.spawn(command, { detached: true, stdin: "ignore", stdout: Bun.file(log), stderr: Bun.file(log) });
  child.unref();
  await until(() => child.exitCode !== null || toldOf(folder) !== undefined, "The trial");
  const told = toldOf(folder);
  if (told) return told;
  const logs = ["trial", "node", "web"].map((name) => join(folder, `${name}.log`));
  const said = (
    await Promise.all(
      logs.map((file) =>
        Bun.file(file)
          .text()
          .catch(() => ""),
      ),
    )
  ).join("\n");
  rmSync(folder, { recursive: true, force: true });
  throw new Error(`The trial did not start:\n${said.slice(-4000)}`);
}

const scenes = () => {
  const { stdout } = Bun.spawnSync([process.execPath, join(import.meta.dir, "trial-agent.ts"), "--list"]);
  return stdout.toString().trimEnd();
};

async function play(words: string, on: string | undefined): Promise<void> {
  const list = scenes();
  const isThere = (name: string) => new RegExp(`^/${name}\\b`, "m").test(list);
  if (words === "/") return console.log(list);
  const missing = [...words.matchAll(/^\/(\w+)/gm)].find(([, name]) => !isThere(name!));
  if (missing) throw new Error(`${missing[0]} is not there to play. These are:\n${list}`);
  if (!on) await waitForStarting();
  const old = on ? theOne(on) : running()[0];
  const told = old ?? (await start(true));
  const { ask, sessions, close } = await connectTo(told.address);
  const { id } = await ask<{ id: string }>("session/create", {
    ...{ agent: "trial", cwd: join(told.folder, "home/shop"), config: {} },
  });
  tell({ ...toldOf(told.folder)!, chats: [...toldOf(told.folder)!.chats, { id, title: words, says: words }] });
  await writeTo(ask, id, words);
  const now = () => sessions().find((session) => session.id === id);
  const isSettled = () => {
    const { status, takeover, endedAt, background } = now() ?? {};
    return status === "waiting" || !!takeover || (status === "idle" && (endedAt !== undefined || !!background));
  };
  for (const end = Date.now() + PLAY_MS; Date.now() < end && !isSettled();) await Bun.sleep(50);
  const { status, failed, background, takeover } = now() ?? {};
  const state = failed ? "failed" : takeover || status === "waiting" ? "waits for an answer" : status;
  console.log(`${told.address}/s/${id}  ${state}${background ? ", with work in the background" : ""}`);
  const port = new URL(told.address).port;
  console.log(
    old
      ? `In the trial that runs since ${sinceOf(told)}: end it only if you began it`
      : `A new trial: end it with \`bun run trial end --on ${port}\``,
  );
  console.log(`Logs: ${told.folder} (web.log has the warnings of the page too)`);
  close();
}

async function restart(told: Told): Promise<void> {
  process.kill(told.pid, "SIGUSR2");
  await until(() => {
    if (!isAlive(told.pid)) throw new Error("The trial ended: its node did not start again");
    return toldOf(told.folder)!.starts > told.starts;
  }, "The node");
  console.log(`${told.address} has a new node, and its agents went on`);
}

async function end({ pid, address, folder }: Told): Promise<void> {
  process.kill(pid, "SIGTERM");
  await until(() => !isAlive(pid), `The end of ${address}`);
  console.log(`${address} has ended, and ${folder} is gone`);
}

try {
  const { values, positionals } = parseArgs({
    options: { empty: { type: "boolean", default: false }, on: { type: "string" }, help: { type: "boolean" } },
    allowPositionals: true,
  });
  const [command, ...rest] = positionals;
  if (values.help) console.log(HELP);
  else if (command === undefined) await run(mkdtempSync(join(TEMP, PREFIX)), values.empty, sayReady);
  // Only for `start`, which has made the folder.
  else if (command === "run") await run(rest[0]!, values.empty, () => {});
  else if (command === "start") sayReady(await start(values.empty));
  else if (command === "play" && rest.length > 0) await play(rest.join("\n"), values.on);
  else if (command === "list") {
    for (const one of running())
      console.log(`${one.address}  since ${sinceOf(one)}, ${one.chats.length} chats, ${one.folder}`);
  } else if (command === "restart") await restart(theOne(values.on));
  else if (command === "end") await end(theOne(values.on));
  else throw new Error(HELP);
  process.exit(0);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
