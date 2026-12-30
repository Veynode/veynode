import { readdirSync } from "node:fs";

import { answerOf } from "../../programs";

/** All that the browser needs of Debian, Ubuntu and what is made of them: the others come with these. */
const PACKAGES = ["libgtk-3-0", "libnss3", "libasound2", "libgbm1"];
/** Those that got another name when the time became 64 bits long there. */
const RENAMED = new Set(["libgtk-3-0", "libasound2"]);

/** The browser lacks libraries, and the person can install them with one command: `libraryLine`. */
export class LacksLibraries extends Error {}

/**
 * What to do when a program did not start, as Linux lacks libraries of it. It names one only, so the others are looked up:
 * a server without a desktop has none of them. Undefined: that was not why.
 */
export async function whatIsMissing(program: string, said: string): Promise<Error | undefined> {
  const [, first] = /error while loading shared libraries: (\S+):/.exec(said) ?? [];
  if (first === undefined) return undefined;
  if (Bun.which("apt-get"))
    return new LacksLibraries(
      `The browser needs libraries that are not installed on that computer. Install them there once: ${libraryLine()}`,
    );
  const listed = await answerOf(["ldd", program], { ...process.env, LC_ALL: "C" });
  const names = missingIn(listed?.out ?? "", first).join(", ");
  return new Error(`The browser needs libraries that are not installed on that computer: ${names}`);
}

/** From what `ldd` prints. `first`: the one that is known without it, as it says nothing of a script. */
export const missingIn = (listed: string, first: string): string[] => [
  ...new Set([first, ...[...listed.matchAll(/^\s*(\S+) => not found/gm)].map(([, name]) => name!)]),
];

/** `files`: those that dpkg keeps of what is installed. They tell which names this system has, whatever it calls itself. */
export function aptLine(files: string[]): string {
  const isRenamed = files.some((file) => /t64(:\w+)?\.list$/.test(file));
  const names = PACKAGES.map((name) => (isRenamed && RENAMED.has(name) ? `${name}t64` : name));
  // A new server has no list of packages yet.
  return `sudo apt-get update && sudo apt-get install -y --no-install-recommends ${names.join(" ")}`;
}

/** What the person runs once so that the browser has all of them. */
export const libraryLine = (): string => aptLine(installed());

function installed(): string[] {
  try {
    return readdirSync("/var/lib/dpkg/info");
  } catch {
    return [];
  }
}
