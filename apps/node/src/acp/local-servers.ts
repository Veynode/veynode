/**
 * The servers that the agents of chats have left listening on this computer, however they started them: also with `&` or
 * `nohup`, of which the agent says nothing. Claude Code and Codex give each command they run the id of its conversation,
 * and what that starts inherits it. Not found on Windows, which does not tell the environment of another program.
 */
import { readdir, readFile, readlink, stat } from "node:fs/promises";
import { basename } from "node:path";

import { answerOf, isWindows } from "../programs";

export type LocalServer = {
  pid: number;
  /** The lowest of those it listens on: others are mostly for its own use. */
  port: number;
  /** The agent's id of the conversation. */
  conversation: string;
  command: string;
  startedAt?: number | undefined;
  /** The background command of Claude Code that it is of: its output goes into the file of that task. */
  taskId?: string | undefined;
};

/** What a program is, which does not change while it runs. */
type About = Omit<LocalServer, "pid" | "port">;

const MARK = /(?:^|[\s\0])(?:CLAUDE_CODE_SESSION_ID|CODEX_THREAD_ID)=([\w-]+)/;
const OUTPUT = /[\\/]tasks[\\/]([\w-]+)\.output$/;
const ASKS_MS = 5000;
const MOST_ABOVE = 12;
/** Bound the list of process ids passed to lsof, even for unrelated servers. */
const SERVERS_PER_BATCH = 64;

export const conversationOf = (environment: string): string | undefined => MARK.exec(environment)?.[1];
export const taskOfOutput = (path: string): string | undefined => OUTPUT.exec(path)?.[1];

/**
 * The task of the nearest of these processes, itself first, whose output goes into the file of one, from `lsof -Fpn`.
 * One further up may be another: a node that was itself started as a background command.
 */
export function tasksOfLsof(printed: string): (above: number[]) => string | undefined {
  const tasks = new Map<number, string>();
  let pid = 0;
  for (const line of printed.split("\n")) {
    if (line.startsWith("p")) pid = Number(line.slice(1));
    const task = line.startsWith("n") ? taskOfOutput(line) : undefined;
    if (task) tasks.set(pid, task);
  }
  return (above) => {
    for (const one of above) {
      const task = tasks.get(one);
      if (task) return task;
    }
    return undefined;
  };
}

/** Without the folders: they say little and take the room. */
const commandInWords = (words: string[]): string =>
  words
    .filter(Boolean)
    .map((word) => (word.startsWith("/") ? basename(word) : word))
    .join(" ")
    .slice(0, 120);

/** By process, the lowest port it listens on, from `lsof -Fpn`. */
export function portsOfLsof(printed: string): Map<number, number> {
  const ports = new Map<number, number>();
  let pid = 0;
  for (const line of printed.split("\n")) {
    if (line.startsWith("p")) pid = Number(line.slice(1));
    const port = line.startsWith("n") ? Number(/:(\d+)$/.exec(line)?.[1]) : NaN;
    if (pid && port) ports.set(pid, Math.min(port, ports.get(pid) ?? port));
  }
  return ports;
}

/** By socket, the port of those that listen, from `/proc/net/tcp`. */
export function portsOfProc(printed: string): Map<string, number> {
  const ports = new Map<string, number>();
  for (const line of printed.split("\n").slice(1)) {
    const [, local, , state, , , , , , inode] = line.trim().split(/\s+/);
    if (state === "0A" && inode) ports.set(inode, parseInt(local!.split(":").at(-1)!, 16));
  }
  return ports;
}

const printed = async (command: string[]): Promise<string> =>
  // Words in the C locale: `lstart` is read below.
  (await answerOf(command, { ...process.env, LC_ALL: "C" }, ASKS_MS))?.out ?? "";

/** What it takes of one system. */
type System = {
  /** By process. */
  listening: () => Promise<Map<number, number>>;
  /** Of these, those that an agent has started. */
  about: (pids: number[]) => Promise<Map<number, About>>;
};

const mac: System = {
  listening: async () => portsOfLsof(await printed(["/usr/sbin/lsof", "-nP", "-iTCP", "-sTCP:LISTEN", "-Fpn"])),

  about: async (pids) => {
    const found = new Map<number, About>();
    const columns = async (flags: string[]) => {
      const lines = await printed(["/bin/ps", ...flags, "-ww", "-o", "pid=,command=", "-p", pids.join(",")]);
      return new Map(lines.split("\n").map((line) => [parseInt(line, 10), line.replace(/^\s*\d+\s+/, "")]));
    };
    // `-E` puts the environment after the command, so that one is asked for alone too.
    const [commands, withEnvironment] = [await columns([]), await columns(["-E"])];
    const marked = pids.flatMap((pid) => {
      const command = commands.get(pid);
      const conversation = command && conversationOf(withEnvironment.get(pid)?.slice(command.length) ?? "");
      return conversation ? [{ pid, command, conversation }] : [];
    });
    if (marked.length === 0) return found;
    const table = await printed(["/bin/ps", "-axo", "pid=,ppid=,lstart="]);
    const processes = new Map(
      table.split("\n").map((line) => {
        const [pid, parent, ...began] = line.trim().split(/\s+/);
        return [Number(pid), { parent: Number(parent), began: Date.parse(began.join(" ")) }];
      }),
    );
    for (let start = 0; start < marked.length; start += SERVERS_PER_BATCH) {
      const batch = marked.slice(start, start + SERVERS_PER_BATCH).map((one) => {
        const above = [one.pid];
        while (above.length < MOST_ABOVE) {
          const parent = processes.get(above.at(-1)!)?.parent;
          if (!parent || parent === 1) break;
          above.push(parent);
        }
        return { ...one, above };
      });
      const ids = new Set(batch.flatMap(({ above }) => above));
      const outputs = await printed(["/usr/sbin/lsof", "-a", "-p", [...ids].join(","), "-d", "1", "-Fpn"]);
      const nearestTask = tasksOfLsof(outputs);
      for (const { pid, command, conversation, above } of batch) {
        const taskId = nearestTask(above);
        const startedAt = processes.get(pid)?.began || undefined;
        found.set(pid, { conversation, command: commandInWords(command.split(" ")), startedAt, taskId });
      }
    }
    return found;
  },
};

const read = (path: string) => readFile(path, "utf8").catch(() => "");

const linux: System = {
  listening: async () => {
    const sockets = portsOfProc(`${await read("/proc/net/tcp")}\n${await read("/proc/net/tcp6")}`);
    const ports = new Map<number, number>();
    for (const name of await readdir("/proc")) {
      const pid = Number(name);
      if (!pid) continue;
      // Those of other accounts are closed to us.
      for (const fd of await readdir(`/proc/${pid}/fd`).catch(() => [])) {
        const link = await readlink(`/proc/${pid}/fd/${fd}`).catch(() => "");
        const port = sockets.get(/^socket:\[(\d+)\]$/.exec(link)?.[1] ?? "");
        if (port) ports.set(pid, Math.min(port, ports.get(pid) ?? port));
      }
    }
    return ports;
  },

  about: async (pids) => {
    const found = new Map<number, About>();
    for (const pid of pids) {
      const conversation = conversationOf(await read(`/proc/${pid}/environ`));
      if (!conversation) continue;
      let taskId: string | undefined;
      let above = pid;
      for (let step = 0; !taskId && above > 1 && step < MOST_ABOVE; step++) {
        taskId = taskOfOutput(await readlink(`/proc/${above}/fd/1`).catch(() => ""));
        // After the name, which may have spaces: the state, then the parent.
        above = Number((await read(`/proc/${above}/stat`)).split(") ").at(-1)?.split(" ")[1]);
      }
      const command = commandInWords((await read(`/proc/${pid}/cmdline`)).split("\0"));
      const startedAt = await stat(`/proc/${pid}`).then(
        ({ ctimeMs }) => Math.round(ctimeMs),
        () => undefined,
      );
      found.set(pid, { conversation, command, startedAt, taskId });
    }
    return found;
  },
};

export class LocalServers {
  /** By process, so that each is only asked about once. Null: no agent has started it. */
  #known = new Map<number, About | null>();
  #looking: Promise<LocalServer[]> | undefined;

  constructor(private readonly system = process.platform === "darwin" ? mac : isWindows ? undefined : linux) {}

  /** Those that listen now. */
  look(): Promise<LocalServer[]> {
    this.#looking ??= this.#look().finally(() => (this.#looking = undefined));
    return this.#looking;
  }

  /** Ends one, unless it is gone, or its number is another program's by now. */
  async stop(pid: number, conversation: string): Promise<void> {
    this.#known.delete(pid);
    const still = (await this.look()).some((one) => one.pid === pid && one.conversation === conversation);
    if (!still) return;
    process.kill(pid, "SIGTERM");
    for (let tries = 0; tries < 25 && (await this.look()).some((one) => one.pid === pid); tries++) await Bun.sleep(200);
  }

  async #look(): Promise<LocalServer[]> {
    if (!this.system) return [];
    const ports = await this.system.listening();
    const unknown = [...ports.keys()].filter((pid) => !this.#known.has(pid));
    const about = unknown.length > 0 ? await this.system.about(unknown) : new Map<number, About>();
    for (const pid of unknown) this.#known.set(pid, about.get(pid) ?? null);
    // Its number may be another program's next time.
    for (const pid of this.#known.keys()) if (!ports.has(pid)) this.#known.delete(pid);
    return [...ports].flatMap(([pid, port]) => {
      const one = this.#known.get(pid);
      return one ? [{ pid, port, ...one }] : [];
    });
  }
}
