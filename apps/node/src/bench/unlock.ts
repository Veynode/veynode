import { dlopen, FFIType, ptr, read } from "bun:ffi";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { answerOf, ofWindows } from "../programs";

const POWERSHELL = String.raw`WindowsPowerShell\v1.0\powershell.exe`;
/** `WTSSessionInfoEx`, and where its answer says whether the session is locked. */
const SESSION_INFO = 25;
const FLAGS_AT = 16;
const LOCKED = 0;

/** An engine with the rights of the system, which the service holds until this is ended. */
export type LockEngine = { port: Promise<number>; kill: () => void; exited: Promise<unknown> };

/**
 * Typing the password on a locked Windows from afar. Only a program with the rights of the system sees the lock screen:
 * `unlock.exe` sets up a service that starts the engine so, and only while the session is locked.
 */
export class Unlock {
  /** `program` is ours, and `engine` the one the service gets a copy of. */
  constructor(
    readonly program: string,
    readonly engine: () => string | undefined,
    readonly installed = join(process.env.ProgramFiles ?? String.raw`C:\Program Files`, "Veynode Unlock"),
  ) {}

  /** Null: this computer has no program for it. `isStale`: the service is that of another version. */
  state(): { isOn: boolean; isStale: boolean } | null {
    const engine = this.engine();
    if (!existsSync(this.program) || !engine) return null;
    const theirs = [join(this.installed, "unlock.exe"), join(this.installed, "relay-engine.exe")];
    if (!theirs.every((file) => existsSync(file))) return { isOn: false, isStale: false };
    const isStale = [this.program, engine].some((ours, i) => !readFileSync(ours).equals(readFileSync(theirs[i]!)));
    return { isOn: true, isStale };
  }

  get isOn(): boolean {
    return existsSync(join(this.installed, "unlock.exe"));
  }

  /** Windows asks on its own screen for an administrator, and this waits for that. */
  async set(on: boolean): Promise<void> {
    const engine = this.engine();
    if (on && !engine) throw new Error("There is no program for the screen here");
    let what = ["remove"];
    if (on) {
      const who = await answerOf([ofWindows("whoami.exe"), "/user", "/fo", "csv", "/nh"], process.env);
      const sid = who?.text.match(/S-1-[\d-]+/)?.[0];
      if (!sid) throw new Error("Windows does not say which account this is");
      what = ["install", sid, `"${engine}"`];
    }
    const quoted = (word: string) => `'${word.replaceAll("'", "''")}'`;
    const script = `exit (Start-Process -FilePath ${quoted(this.program)} -ArgumentList ${what.map(quoted).join(",")} -Verb RunAs -WindowStyle Hidden -Wait -PassThru).ExitCode`;
    const done = await Bun.spawn([ofWindows(POWERSHELL), "-NoProfile", "-NonInteractive", "-Command", script], {
      stdio: ["ignore", "ignore", "ignore"],
      windowsHide: true,
    }).exited;
    if (done !== 0) throw new Error(on ? "Windows did not set it up" : "Windows did not take it away");
  }

  start(token: string, isForSmall: boolean, display: string | undefined): LockEngine {
    const child = Bun.spawn([this.program, "ask", token, isForSmall ? "1" : "0", display ?? "-"], {
      stdin: "pipe",
      stdout: "pipe",
      stderr: "ignore",
      windowsHide: true,
    });
    return { port: portOf(child.stdout), kill: () => child.kill(), exited: child.exited };
  }
}

/** What `unlock.exe ask` says first: `port <number>`, or `no <why>`. */
async function portOf(output: ReadableStream<Uint8Array>): Promise<number> {
  let said = "";
  const decoder = new TextDecoder();
  for await (const part of output) {
    said += decoder.decode(part);
    if (said.includes("\n")) break;
  }
  const port = Number(/^port (\d+)/.exec(said)?.[1]);
  if (!port) throw new Error(said.replace(/^no /, "").trim() || "The lock screen cannot be shown");
  return port;
}

let wts: (() => boolean) | undefined;

/** Whether the screen of the session of this program is locked. Only Windows says it here. */
export function isLocked(): boolean {
  wts ??= lockReader();
  return wts();
}

function lockReader(): () => boolean {
  const { symbols } = dlopen("wtsapi32.dll", {
    WTSQuerySessionInformationW: {
      args: [FFIType.ptr, FFIType.u32, FFIType.i32, FFIType.ptr, FFIType.ptr],
      returns: FFIType.i32,
    },
    WTSFreeMemory: { args: [FFIType.ptr], returns: FFIType.void },
  });
  return () => {
    const at = new BigUint64Array(1);
    const size = new Uint32Array(1);
    // The server and the session this program is in.
    if (!symbols.WTSQuerySessionInformationW(null, 0xffffffff, SESSION_INFO, ptr(at), ptr(size))) return false;
    const info = Number(at[0]) as ReturnType<typeof ptr>;
    const locked = read.i32(info, FLAGS_AT) === LOCKED;
    symbols.WTSFreeMemory(info);
    return locked;
  };
}
