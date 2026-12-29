import { statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";

import { isWindows, shell } from "../programs";

type Environment = Record<string, string | undefined>;

/** What a shell reads as somebody signs in, by its name. What these read in turn nobody knows. */
const FILES: Record<string, string[]> = {
  zsh: [".zshenv", ".zprofile", ".zshrc", ".zlogin"],
  bash: [".bash_profile", ".bash_login", ".profile", ".bashrc"],
  fish: ["config.fish", "conf.d"],
};

export function shellFiles(program = shell(), env: Environment = process.env, home = homedir()): string[] {
  const name = basename(program);
  const folder =
    name === "zsh"
      ? env.ZDOTDIR || home
      : name === "fish"
        ? join(env.XDG_CONFIG_HOME || join(home, ".config"), "fish")
        : home;
  const files = (FILES[name] ?? [".profile"]).map((file) => join(folder, file));
  // The one that may say where the others are.
  return name === "zsh" && folder !== home ? [join(home, ".zshenv"), ...files] : files;
}

const stampOf = (files: string[]): string =>
  files
    .map((file) => {
      const found = statSync(file, { throwIfNoEntry: false });
      return found ? `${found.mtimeMs} ${found.size}` : "";
    })
    .join();

/**
 * Has `env` as the shell sets it now. What it no longer sets goes, and what this program itself has changed since stays.
 */
function renew(env: Environment, before: Environment, now: Environment): void {
  for (const name of Object.keys(before)) if (!(name in now) && env[name] === before[name]) delete env[name];
  for (const [name, value] of Object.entries(now)) if (value !== before[name]) env[name] = value;
}

/**
 * What the person's shell sets, which the agents get. It is asked as the node starts, and again before an agent starts
 * and before each turn, when the person has changed a file of their shell: such as the key or the model in it. One that
 * runs starts anew for it with its next turn.
 */
export class ShellEnvironment {
  /** Another one each time that something is set differently. */
  version = 0;
  #known: Environment = {};
  #stamp: string | undefined;
  #reading: Promise<void> | undefined;
  readonly #read: () => Promise<Environment | undefined>;
  readonly #files: () => string[];
  readonly #env: Environment;

  /** `read` says nothing when the shell does not. */
  constructor(read: () => Promise<Environment | undefined>, files = shellFiles, env: Environment = process.env) {
    this.#read = read;
    this.#files = files;
    this.#env = env;
  }

  /** Several that start at once wait for the same. */
  fresh(): Promise<void> {
    return (this.#reading ??= this.#look().finally(() => (this.#reading = undefined)));
  }

  async #look(): Promise<void> {
    // Before it is read: what changes meanwhile is read the next time. And one that says nothing is not asked each time.
    const stamp = stampOf(this.#files());
    if (stamp === this.#stamp) return;
    this.#stamp = stamp;
    const now = await this.#read();
    if (!now) return;
    if (Bun.deepEquals(now, this.#known)) return;
    renew(this.#env, this.#known, now);
    this.#known = now;
    this.version++;
  }
}

let used: ShellEnvironment | undefined;

/** From now on the agents get what this one knows. A node that was started in a terminal has that of the terminal. */
export async function useShell(read: () => Promise<Environment | undefined>): Promise<void> {
  if (isWindows) return;
  used = new ShellEnvironment(read);
  await used.fresh();
}

/** Before an agent starts, and before it is asked something. The answer is another one once the shell sets something else. */
export async function freshEnvironment(): Promise<number> {
  await used?.fresh();
  return used?.version ?? 0;
}
