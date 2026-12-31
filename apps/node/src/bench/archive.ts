import { mkdir, readdir, stat } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

import { answerOf, find, isWindows, ofWindows } from "../programs";
import { COMING, removeComing, settle } from "./disk";
import { codeOf, rooted } from "./on-disk";

/** Large folders take their time. */
const PACKS_MS = 30 * 60_000;
const ENDING = /\.(zip|tar|tgz|tar\.(gz|bz2|xz))$/i;

const MISSING = "There is no program for this here. Install it with: sudo apt install zip unzip";

/**
 * The system's own program for it: none comes with Veynode. `folder` is where it runs, so that the names in the archive
 * begin at these.
 */
function packing(folder: string, names: string[], to: string): string[] {
  if (isWindows) return [ofWindows("tar.exe"), "-a", "-cf", to, "--", ...names];
  // Keeps what a Mac knows of a file beside its bytes, but takes one thing only.
  if (process.platform === "darwin" && names.length === 1)
    return ["/usr/bin/ditto", "-c", "-k", "--sequesterRsrc", "--keepParent", join(folder, names[0]!), to];
  // A name may begin like an option. `-y`: a link stays one, and nothing outside comes with it.
  if (find("zip")) return ["zip", "-qry", to, ...names.map((name) => `./${name}`)];
  if (find("bsdtar")) return ["bsdtar", "-a", "-cf", to, "--", ...names];
  throw new Error(MISSING);
}

function unpacking(path: string, to: string): string[] {
  const isZip = /\.zip$/i.test(path);
  if (isWindows) return [ofWindows("tar.exe"), "-xf", path, "-C", to];
  if (isZip && process.platform === "darwin") return ["/usr/bin/ditto", "-x", "-k", path, to];
  if (isZip && find("unzip")) return ["unzip", "-qq", path, "-d", to];
  if (find("bsdtar")) return ["bsdtar", "-xf", path, "-C", to];
  if (!isZip && find("tar")) return ["tar", "-xf", path, "-C", to];
  throw new Error(MISSING);
}

/** Does it in a folder that nobody sees, and takes that away however it ends. */
async function aside<T>(folder: string, work: (coming: string) => Promise<T>): Promise<T> {
  const coming = join(folder, `${COMING}${crypto.randomUUID().slice(0, 8)}`);
  await mkdir(coming, { mode: 0o700 }).catch((error: unknown) => {
    if (codeOf(error) === "ENOENT") throw new Error("This folder is gone");
    throw new Error("Nothing can be written into this folder");
  });
  try {
    return await work(coming);
  } finally {
    await removeComing(coming).catch(() => {});
  }
}

async function run(command: string[], cwd: string, failed: string): Promise<void> {
  // An empty input: one that asks for a password gets none, and ends.
  const said = await answerOf(command, process.env, PACKS_MS, { cwd, input: "", alone: true });
  if (said?.code !== 0) throw new Error(failed);
}

/** As the Finder calls them: by the one thing that is in it, or "Archive". */
export async function compressOnDisk(paths: string[]): Promise<string> {
  const all = paths.map(rooted);
  const folder = dirname(all[0]!);
  if (all.some((path) => dirname(path) !== folder)) throw new Error("Only what is in one folder goes into one archive");
  const names = all.map((path) => basename(path));
  const called = `${names.length === 1 ? names[0] : "Archive"}.zip`;
  return await aside(folder, async (coming) => {
    const made = join(coming, called);
    await run(packing(folder, names, made), folder, "It could not be compressed");
    return (await settle(made, folder, "both"))!;
  });
}

/** One thing in it comes as it is, more of them in a folder by the archive's name. Nothing there is replaced. */
export async function extractOnDisk(path: string): Promise<string> {
  const from = rooted(path);
  if (!ENDING.test(from)) throw new Error("This is no zip or tar file");
  if (!(await stat(from).catch(() => undefined))?.isFile()) throw new Error("This file is not there any more");
  const folder = dirname(from);
  return await aside(folder, async (coming) => {
    const stem = basename(from).replace(ENDING, "") || "Archive";
    const all = join(coming, stem);
    await mkdir(all);
    const failed = "It could not be extracted: it may be damaged or need a password";
    await run(unpacking(from, all), folder, failed);
    // What a Mac puts in beside, which only a Mac takes back into its files.
    const names = (await readdir(all)).filter((name) => name !== "__MACOSX");
    if (names.length === 0) throw new Error("There is nothing in it");
    return (await settle(names.length === 1 ? join(all, names[0]!) : all, folder, "both"))!;
  });
}
