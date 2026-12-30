import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { lstat, readdir, rm, rmdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const DAY_MS = 86_400_000;
/** Beside the folder: since when its files are whole. */
const CAME = ".came";

const timeOf = async (path: string) => (await lstat(path).catch(() => undefined))?.mtimeMs;

/** Whether somebody has changed one of them since. */
async function isChanged(path: string, since: number): Promise<boolean> {
  const about = await lstat(path);
  if (!about.isDirectory()) return about.mtimeMs > since;
  for (const name of await readdir(path)) if (await isChanged(join(path, name), since)) return true;
  return false;
}

/** Throws away what was left in such folders for a day, but nothing that an app has written into since. */
export async function sweep(all: string, now = Date.now()): Promise<void> {
  for (const name of await readdir(all).catch(() => [])) {
    if (name.endsWith(CAME)) continue;
    const folder = join(all, name);
    const came = (await timeOf(folder + CAME)) ?? (await timeOf(folder));
    if (came === undefined || now - came < DAY_MS || (await isChanged(folder, came).catch(() => true))) continue;
    await rm(folder, { recursive: true, force: true });
    await rm(folder + CAME, { force: true });
  }
}

/**
 * A folder in `all` where dragged files of another computer wait until the app that they were let go on has them. On
 * Windows it copies them out of there. On Linux it is told only where they are: a file manager moves them away, but an
 * editor opens them right there, so they stay for a while.
 */
export class WaitingRoom {
  readonly folder: string;

  constructor(all: string) {
    this.folder = join(all, randomUUID());
    mkdirSync(this.folder, { recursive: true, mode: 0o700 });
    void sweep(all).catch(() => {});
  }

  /** The program that gave them to the app has ended. */
  async leave(): Promise<void> {
    if (process.platform === "win32") return await rm(this.folder, { recursive: true, force: true }).catch(() => {});
    // Only an empty one goes.
    await rmdir(this.folder).catch(() => writeFile(this.folder + CAME, "").catch(() => {}));
  }
}
