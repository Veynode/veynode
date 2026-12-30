import { ended, endGroup, endProgram, outside, OWN_GROUP } from "../programs";

export type Command = { command: string[]; cwd: string; env: Record<string, string | undefined> };

/** The program of an agent, wherever it runs: in this process, or in the one that keeps it over a restart. */
export type AgentProcess = {
  input: WritableStream<Uint8Array>;
  output: ReadableStream<Uint8Array>;
  /** `hangs`: it did not stop when it was told to. Resolves when it is over. */
  end: (how?: "hangs") => Promise<void>;
  exited: Promise<void>;
  /** Whether it was ended from outside with no way to say a word, as Linux does when memory runs out. */
  killed: () => Promise<boolean>;
  /** The end of what it wrote to its error output. */
  lastWords: () => Promise<string>;
};

const LAST_WORDS = 2000;
const LAST_WORDS_MS = 1000;
/** How long an agent has to end by itself. */
const GRACE_MS = 3000;
/** What Claude's adapter writes there at each start, and is no reason. */
const TIMES = /^\[session\/.*\n?/gm;

export function startAgent({ command, cwd, env }: Command): AgentProcess {
  const child = Bun.spawn(outside(command), {
    cwd,
    env,
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
    // It leads a group of its own, so that an agent that hangs can be ended with it.
    detached: OWN_GROUP,
    // Who starts it has no console, and Windows would open one for it.
    windowsHide: true,
  });
  let words = "";
  const listening = (async () => {
    const reader = child.stderr.pipeThrough(new TextDecoderStream()).getReader();
    for (let read = await reader.read(); !read.done; read = await reader.read())
      words = (words + read.value).slice(-LAST_WORDS);
  })();
  /** When it was told to end. */
  let told: number | undefined;
  /** We killed it ourselves: at once, or after it had its time. */
  let forced = false;
  const exited = child.exited.then(() => {
    if (told !== undefined && performance.now() - told >= GRACE_MS) forced = true;
  });
  return {
    input: new WritableStream({
      async write(chunk) {
        void child.stdin.write(chunk);
        await child.stdin.flush();
      },
      async close() {
        await child.stdin.end();
      },
    }),
    output: child.stdout,
    end(how) {
      told ??= performance.now();
      if (how === "hangs" && child.exitCode === null && child.signalCode === null) forced = true;
      endProgram(child);
      if (how !== "hangs") return ended(child, GRACE_MS);
      // The adapter does end, and leaves behind an agent that listens to nobody. Only then: what a hook of the person's
      // started may be there to stay.
      return new Promise((resolve) => {
        const end = () => {
          process.off("exit", end);
          endGroup(child);
          resolve();
        };
        // This program may stop before that.
        process.once("exit", end);
        setTimeout(end, GRACE_MS);
      });
    },
    exited,
    async killed() {
      // Its output may close a moment before it is known how it ended.
      await Promise.race([exited, Bun.sleep(LAST_WORDS_MS)]);
      return !forced && child.signalCode === "SIGKILL";
    },
    // A process the agent started may still hold the output open.
    async lastWords() {
      await Promise.race([listening.catch(() => undefined), Bun.sleep(LAST_WORDS_MS)]);
      return words.replace(TIMES, "").trim();
    },
  };
}
