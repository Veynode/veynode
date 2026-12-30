import { beginning } from "@veynode/protocol/printed";

import {
  codeOf,
  endGroup,
  isWindows,
  outside,
  OWN_GROUP,
  ownEnvironment,
  shell,
  shellCommand,
  withSearchPath,
} from "../programs";

/** As long as Claude Code gives a command. */
const MOST_MS = 120_000;
/** So much of what it prints is kept of each: the agent has to read it. */
const MOST = 30_000;

/**
 * One command of the person's in their shell, and what it printed. For who waits for nothing it may ask. `end`: of much
 * the last is kept, and not the first. `started`: hears which process it is. `code`: how it
 * ended, which Bun may miss. `cut`: it was ended here.
 */
export async function runOnce(
  command: string,
  cwd: string,
  {
    ms = MOST_MS,
    signal,
    end: keepsEnd = false,
    started,
  }: { ms?: number; signal?: AbortSignal; end?: boolean; started?: (pid: number) => void } = {},
): Promise<{ stdout: string; stderr: string; code: number | "cut" | undefined }> {
  // `detached`: what it started can be ended with it.
  const child = Bun.spawn(outside(commandOf(command)), {
    cwd,
    env: withSearchPath(ownEnvironment()),
    ...{ stdin: "ignore", stdout: "pipe", stderr: "pipe", detached: OWN_GROUP, windowsHide: true },
  });
  started?.(child.pid);
  const [stdout, stderr] = [new Kept(keepsEnd), new Kept(keepsEnd)];
  let timer: Timer | undefined;
  const late = new Promise<"late">((resolve) => {
    const end = () => {
      // At once: the node may be about to stop.
      endGroup(child);
      resolve("late");
    };
    timer = setTimeout(end, ms);
    signal?.addEventListener("abort", end, { once: true });
    if (signal?.aborted) end();
  });
  const said = Promise.all([stdout.read(child.stdout), stderr.read(child.stderr)]);
  const isLate = (await Promise.race([said, late])) === "late";
  clearTimeout(timer);
  const notes: string[] = [];
  let code: number | "cut" | undefined;
  if (isLate) {
    code = "cut";
    notes.push(signal?.aborted ? "Stopped" : `Stopped after ${Math.round(ms / 1000)} seconds`);
  } else {
    code = await codeOf(child);
    if (code) notes.push(`Exit code ${code}`);
  }
  return { stdout: stdout.text, stderr: [stderr.text, ...notes].filter(Boolean).join("\n"), code };
}

/**
 * PowerShell writes in the old letters of the country, and says of a program that failed only that it did. Ended at once,
 * it would also lose a table that it still lays out, and all after that: `Out-Default` waits for it.
 */
function commandOf(command: string): string[] {
  if (!isWindows) return [shell(), "-l", "-c", command];
  const [program = "", ...options] = shellCommand();
  if (options.length === 0) return [program, "/d", "/s", "/c", command];
  const before = "$OutputEncoding = [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)\n. {";
  const after =
    "$veynodeDone = $? } | Out-Default\nif (-not $veynodeDone) { if ($LASTEXITCODE) { exit $LASTEXITCODE } exit 1 }";
  return [
    program,
    ...options,
    "-NonInteractive",
    "-OutputFormat",
    "Text",
    "-Command",
    [before, command, after].join("\n"),
  ];
}

class Kept {
  text = "";
  constructor(private readonly end: boolean) {}
  async read(stream: ReadableStream<Uint8Array>): Promise<void> {
    const decoder = new TextDecoder();
    for await (const chunk of stream) {
      if (this.end) {
        this.text = (this.text + decoder.decode(chunk, { stream: true })).slice(-MOST);
        continue;
      }
      if (this.text.length > MOST) continue;
      this.text += decoder.decode(chunk, { stream: true });
      if (this.text.length > MOST) this.text = `${beginning(this.text, MOST)}\n(The rest is left out)`;
    }
  }
}
