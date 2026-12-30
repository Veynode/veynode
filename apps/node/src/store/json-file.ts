import {
  closeSync,
  copyFileSync,
  existsSync,
  fsyncSync,
  linkSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname } from "node:path";

import { onceFreeSync } from "./held";

/**
 * What a file of Veynode's says, or undefined when there is none. One that cannot be read, as after a change by hand
 * or by another account, is put aside under another name: the next `replaceFile` would lose all that is in it.
 */
export function readJson<T>(file: string): T | undefined {
  if (!existsSync(file)) return undefined;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch (error) {
    const aside = asideOf(file);
    renameSync(file, aside);
    console.warn(`${file} cannot be read and is now called ${basename(aside)}:`, error);
    return undefined;
  }
}

const asideOf = (file: string): string => `${file}.broken-${Date.now()}`;

/** Leaves something out of a file for good. All that was in it is still there under another name. */
export function leaveOut(file: string, what: string, rest: unknown): void {
  const aside = asideOf(file);
  copyFileSync(file, aside);
  replaceFile(file, JSON.stringify(rest));
  console.warn(`${what} in ${file} cannot be used and is left out. ${basename(aside)} still has it`);
}

/** Only the person's account reads it: these files have keys in them. */
export function replaceFile(file: string, text: string | Iterable<string>): void {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  // Written beside it first, so that a crash leaves the old one or the new one.
  const next = openSync(`${file}.new`, "w", 0o600);
  try {
    for (const piece of typeof text === "string" ? [text] : text) writeFileSync(next, piece);
    fsyncSync(next);
  } finally {
    closeSync(next);
  }
  // Whoever reads it at this moment holds it.
  onceFreeSync(() => renameSync(`${file}.new`, file));
}

/** A key of this computer's own, made when it is first asked for. Of several that ask at once, all get the same. */
export function keyIn(file: string, encoding: "hex" | "base64url"): string {
  const kept = () => (existsSync(file) ? readFileSync(file, "utf8").trim() : undefined);
  const before = kept();
  if (before) return before;
  // An empty one, as a crash may leave, would let everybody in.
  if (before === "") rmSync(file, { force: true });
  const key = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString(encoding);
  const mine = `${file}.${crypto.randomUUID()}`;
  replaceFile(mine, `${key}\n`);
  try {
    // Unlike a rename, it fails where another one has just put theirs.
    linkSync(mine, file);
    return key;
  } catch {
    const theirs = kept();
    if (theirs) return theirs;
    // A disk without links.
    replaceFile(file, `${key}\n`);
    return key;
  } finally {
    rmSync(mine, { force: true });
  }
}
