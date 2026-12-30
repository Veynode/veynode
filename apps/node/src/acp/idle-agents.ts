import { readFileSync } from "node:fs";
import { totalmem } from "node:os";

/** So many agents with nothing to do stay ready. Each of them, with what it starts, takes 150 to 300 MB. */
const MOST = 3;
/** With less than this, one: three of them would leave no room for those at work. */
const SMALL = 4 * 1024 ** 3;

export const mostIdle = (bytes: number): number => (bytes < SMALL ? 1 : MOST);

const read = (file: string): string | undefined => {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
};

/**
 * So much memory there is for Veynode and its agents: that of the computer, or less where Linux limits a group that they
 * are in, such as all of a user's. The limit may stand on any group above theirs.
 */
export function memoryLimit(file = read, total = totalmem()): number {
  let least = total;
  for (const line of file("/proc/self/cgroup")?.split("\n") ?? []) {
    const [, controllers, group] = /^\d+:([^:]*):(\/.*)$/.exec(line) ?? [];
    if (group === undefined) continue;
    // Version 2 has one tree for all, version 1 one for memory.
    const [root, name] =
      controllers === ""
        ? ["/sys/fs/cgroup", "memory.max"]
        : controllers!.split(",").includes("memory")
          ? ["/sys/fs/cgroup/memory", "memory.limit_in_bytes"]
          : [];
    if (!root) continue;
    const parts = group.split("/").filter(Boolean);
    for (let depth = parts.length; depth >= 0; depth--) {
      // "max", or no such file, is no limit. Version 1 says that with a number larger than any memory.
      const limit = Number(file([root, ...parts.slice(0, depth), name].join("/"))?.trim() || NaN);
      if (limit < least) least = limit;
    }
  }
  return least;
}

/** The agents of all sessions that run and have nothing to do. When there are too many, the one idle longest ends. */
export class IdleAgents {
  readonly #rest = new Map<string, () => void>();

  constructor(private readonly most = MOST) {}

  /** `rest` ends the agent. The next prompt starts it again. */
  add(sessionId: string, rest: () => void): void {
    this.remove(sessionId);
    this.#rest.set(sessionId, rest);
    const [first] = this.#rest;
    if (!first || this.#rest.size <= this.most) return;
    this.remove(first[0]);
    first[1]();
  }

  /** It works again, or has ended. */
  remove(sessionId: string): void {
    this.#rest.delete(sessionId);
  }
}
