import type {
  DiskAbout,
  DiskEntry,
  DiskFolder,
  DiskFound,
  DiskItem,
  DiskTree,
  FileContent,
  Params,
  SameName,
  Size,
} from "@veynode/protocol";
import type { BigIntStats, Stats } from "node:fs";
import { lstat, open, readdir, readlink, realpath, rename, rmdir, stat, statfs, unlink } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, extname, join } from "node:path";

import { plainPath } from "../programs";
import { readFile, versionOf } from "./file";
import { extrasOf, forkOf, keepsBeside, withoutBeside } from "./mac-extras";
import { codeOf, isThere, isWithin, refused, rooted } from "./on-disk";
import { systemLook } from "./system-look";
import { type Gone, hasTrash, putBack, trash } from "./trash";

/** More would be long to send and to draw. */
const MOST_LISTED = 5000;
const MOST_FOUND = 100;
/** So many files and folders are looked at for a search, the nearest first, and for no longer than this. */
const MOST_WALKED = 200_000;
const FIND_MS = 4000;
/** So many go to another computer at once: their list is one message. */
const MOST_ITEMS = 200_000;
/** What is on its way is in a folder that begins like this, and nothing of it is shown. */
export const COMING = ".veynode-coming-";
const isComing = (name: string) => name.startsWith(COMING) || name.startsWith(`._${COMING}`);
/** Nobody looks for something in these, and they have more files than all the rest. */
const NEVER_WALKED = new Set(["node_modules", "Library", "AppData", "__pycache__", "target", "venv"]);

export type Piece = Omit<Params<"disk/piece">, "channel">;

const { compare } = new Intl.Collator("en", { numeric: true });
/** What is in a folder now, folders first. Null: it is still the `known` version. */
export async function listDisk(path: string, known?: string): Promise<DiskFolder | null> {
  const at = rooted(path);
  const parent = dirname(at);
  const place = { path: plainPath(at), parent: parent === at ? null : plainPath(parent) };
  const names = await readdir(at).catch((error: unknown) => {
    // As in `listFolders`.
    if (process.platform === "darwin" && codeOf(error) === "EPERM") return undefined;
    if (codeOf(error) === "ENOENT") throw new Error("This folder is gone");
    if (codeOf(error) === "ENOTDIR") throw new Error("This is not a folder");
    throw refused(error, basename(at));
  });
  if (!names) return known === "kept" ? null : { ...place, version: "kept", entries: [], isKept: true };
  const shown = names.filter((name) => !isComing(name));
  const entries = (await Promise.all(shown.slice(0, MOST_LISTED).map((name) => entryOf(at, name)))).flat();
  entries.sort((a, b) => Number(b.folder ?? 0) - Number(a.folder ?? 0) || compare(a.name, b.name));
  const more = shown.length > MOST_LISTED;
  const version = Bun.hash(JSON.stringify([entries, more])).toString(36);
  if (version === known) return null;
  const disk = await statfs(at).catch(() => undefined);
  return { ...place, version, entries, ...(more && { more }), ...(disk && { free: disk.bavail * disk.bsize }) };
}

/** A Mac keeps the size of what is in iCloud, and has nothing of it on the disk. Of a small file that may be so anyway. */
const isAway = ({ size, blocks }: Stats) => process.platform === "darwin" && blocks === 0 && size > 64 * 1024;

async function entryOf(folder: string, name: string): Promise<DiskEntry[]> {
  const path = join(folder, name);
  const own = await lstat(path).catch(() => undefined);
  // It went a moment ago.
  if (!own) return [];
  const about = own.isSymbolicLink() ? await stat(path).catch(() => own) : own;
  const isFolder = about.isDirectory();
  const hidden = name.startsWith(".") || name === "desktop.ini" || name === "Thumbs.db";
  return [
    {
      name,
      ...(isFolder && { folder: true as const }),
      bytes: isFolder ? 0 : about.size,
      changed: Math.round(about.mtimeMs),
      ...(hidden && { hidden: true as const }),
      ...(isAway(about) && { away: true as const }),
    },
  ];
}

/** What a page shows of a file without opening it. `within`: as in `readFile`. */
export async function lookOnDisk(path: string, within?: Size): Promise<FileContent> {
  const at = rooted(path);
  // Without a known version there is always an answer.
  const file = (await readFile(at, undefined, within).catch((error: unknown) => {
    throw refused(error, basename(path));
  }))!;
  // The text of an RTF is not what somebody wrote in it.
  if (!within || !(file.kind === "text" ? /\.rtf$/i.test(at) : file.kind === "other" && file.why === "format"))
    return file;
  const drawn = await systemLook(at, within).catch(() => undefined);
  if (!drawn) return file;
  const { mimeType, bytes, of } = drawn;
  return { kind: "picture", version: file.version, mimeType, data: bytes.toString("base64"), of };
}

/** A folder with very much in it is not counted to its end. */
const ABOUT_MS = 4000;

export async function aboutOnDisk(path: string, most = MOST_WALKED): Promise<DiskAbout> {
  const at = rooted(path);
  const own = await lstat(at).catch((error: unknown) => {
    throw refused(error, basename(at));
  });
  const link = own.isSymbolicLink() ? { link: plainPath(await readlink(at)) } : {};
  const known = {
    path: plainPath(at),
    ...link,
    created: Math.round(own.birthtimeMs),
    changed: Math.round(own.mtimeMs),
  };
  // What a link leads to is not in here.
  if (!own.isDirectory()) return { ...known, bytes: own.size, items: 1 };
  const until = Date.now() + ABOUT_MS;
  const folders = [at];
  let [bytes, items, seen] = [0, 0, 0];
  let more = false;
  while (folders.length > 0) {
    if (seen > most || Date.now() > until) {
      more = true;
      break;
    }
    const folder = folders.pop()!;
    const entries = await readdir(folder, { withFileTypes: true }).catch(() => {
      // One that may not be read: there is more than is known.
      more = true;
      return [];
    });
    seen += entries.length;
    const files = entries.filter((entry) => {
      if (entry.isDirectory()) folders.push(join(folder, entry.name));
      return !entry.isDirectory();
    });
    for (let from = 0; from < files.length; from += 64) {
      const some = files.slice(from, from + 64);
      const sizes = await Promise.all(
        some.map(({ name }) =>
          lstat(join(folder, name)).then(
            ({ size }) => size,
            () => 0,
          ),
        ),
      );
      bytes += sizes.reduce((sum, size) => sum + size, 0);
      items += some.length;
    }
  }
  return { ...known, folder: true, bytes, items, ...(more && { more }) };
}

/** As it is compared: macOS may keep a letter and its accent apart. */
const plain = (text: string) => text.normalize("NFC").toLowerCase();

type Walk = { all: { path: string; folder: boolean; name: string }[]; more: boolean };
/** While the person types, each letter asks again: the disk is read once for all of them, and that is soon forgotten. */
const WALK_KEPT_MS = 10_000;
let lastWalk: { root: string; walk: Promise<Walk> } | undefined;

function walkFrom(root: string): Promise<Walk> {
  if (lastWalk?.root === root) return lastWalk.walk;
  const own = { root, walk: walkNames(root) };
  lastWalk = own;
  const forget = () => {
    if (lastWalk === own) lastWalk = undefined;
  };
  own.walk.then(() => setTimeout(forget, WALK_KEPT_MS).unref(), forget);
  return own.walk;
}

/** The names of what is in a folder and in those inside, the nearest first. */
async function walkNames(root: string): Promise<Walk> {
  const until = Date.now() + FIND_MS;
  const all: Walk["all"] = [];
  const folders = [root];
  let left = MOST_WALKED;
  let more = false;
  for (let at = 0; at < folders.length;) {
    if (left <= 0 || Date.now() > until) {
      more = true;
      break;
    }
    const some = folders.slice(at, at + 16);
    at += some.length;
    const listed = await Promise.all(some.map((folder) => readdir(folder, { withFileTypes: true }).catch(() => [])));
    listed.forEach((entries, i) => {
      left -= entries.length;
      for (const entry of entries) {
        if (entry.name.startsWith(".")) continue;
        const path = join(some[i]!, entry.name);
        const folder = entry.isDirectory();
        all.push({ path, folder, name: plain(entry.name) });
        if (folder && !NEVER_WALKED.has(entry.name)) folders.push(path);
      }
    });
  }
  return { all, more };
}

/** What has all of these words in its name, the best first. */
export async function findOnDisk(text: string, root = homedir()): Promise<DiskFound> {
  const words = plain(text).split(/\s+/).filter(Boolean);
  const { all, more } = await walkFrom(root);
  const found = all
    .filter(({ name }) => words.every((word) => name.includes(word)))
    .map(({ path, folder, name }) => {
      return { path, folder, rank: name === words.join(" ") ? 0 : name.startsWith(words[0]!) ? 1 : 2 };
    });
  found.sort((a, b) => a.rank - b.rank || a.path.length - b.path.length || compare(a.path, b.path));
  return {
    found: found
      .slice(0, MOST_FOUND)
      .map(({ path, folder }) => ({ path: plainPath(path), ...(folder && { folder: true as const }) })),
    more: more || found.length > MOST_FOUND,
  };
}

export async function renameOnDisk(path: string, name: string): Promise<string> {
  const from = rooted(path);
  if (/[/\\\0]/.test(name) || name === "." || name === "..") throw new Error("Nothing can have this name");
  const to = join(dirname(from), name);
  if (to === from) return plainPath(to);
  const [before, there] = await Promise.all([lstat(from).catch(() => undefined), lstat(to).catch(() => undefined)]);
  if (!before) throw new Error("This is not there any more");
  // The same one where a disk makes no difference between large and small letters. A file may have two names, too.
  const isItself = there?.ino === before.ino && plain(name) === plain(basename(from));
  if (there && !isItself) throw new Error("There is already something with this name");
  await rename(from, to).catch((error: unknown) => {
    throw refused(error, basename(from));
  });
  return plainPath(to);
}

/** A name that nothing in this folder has: with a number before its ending. */
export async function freeName(folder: string, name: string): Promise<string> {
  if (!(await isThere(join(folder, name)))) return name;
  const ending = extname(name);
  const stem = name.slice(0, name.length - ending.length);
  for (let i = 2; ; i++) {
    const next = `${stem} ${i}${ending}`;
    if (!(await isThere(join(folder, next)))) return next;
  }
}

/** What a copy beside the first one is called, as in the Finder: "a copy.txt", then "a copy 2.txt". */
export async function copyName(folder: string, name: string): Promise<string> {
  const ending = extname(name);
  const stem = name.slice(0, name.length - ending.length).replace(/ copy( \d+)?$/, "");
  return freeName(folder, `${stem} copy${ending}`);
}

/** Those of these names that something in the folder has already. */
export async function sameNames(folder: string, names: string[]): Promise<string[]> {
  const there = await Promise.all(names.map((name) => isThere(join(folder, name))));
  return names.filter((_, i) => there[i]);
}

const isSame = (a: BigIntStats | undefined, b: BigIntStats | undefined) => !!a && a.ino === b?.ino && a.dev === b.dev;

/** Whether the folder this is in is the other one, whatever way leads to it. */
async function isRightIn(path: string, folder: string): Promise<boolean> {
  const [own, other] = await Promise.all([dirname(path), folder].map((one) => stat(one, { bigint: true })));
  return isSame(own, other);
}

/** What would be replaced may have in it what is to take its place, and both would go. */
export async function keepsItself(path: string, folder: string): Promise<void> {
  const about = (one: string) => lstat(one, { bigint: true }).catch(() => undefined);
  const wanted = await about(join(folder, basename(path)));
  if (!wanted) return;
  for (let at = await realpath(dirname(path)); at !== dirname(at); at = dirname(at))
    if (isSame(wanted, await about(at)))
      throw new Error(`It is in what it would replace. Take it out of there first. ${basename(path)}`);
}

/** Before anything is done: where there is no Trash, nothing can be replaced. */
export function mayReplace(): void {
  if (hasTrash()) return;
  throw new Error("This computer has no Trash for what would be replaced. Keep both");
}

/** One after the other: two that come at the same time by the same name would both find it free. */
let settling: Promise<unknown> = Promise.resolve();
export function settle(...what: Parameters<typeof settleNow>): Promise<string | undefined> {
  const mine = settling.then(() => settleNow(...what));
  settling = mine.catch(() => {});
  return mine;
}

/**
 * Something that is whole gets its place in a folder. Undefined: it was to be left out. `replaced`: gets what was there
 * by its name, and is in the Trash.
 */
async function settleNow(
  at: string,
  folder: string,
  same: SameName | undefined,
  replaced: Gone[] = [],
  nameFor = freeName,
): Promise<string | undefined> {
  const name = basename(at);
  const wanted = join(folder, name);
  let before: Gone[] = [];
  if (await isThere(wanted)) {
    if (same === "skip") return undefined;
    if (same === "replace") before = await trash([wanted]);
  }
  const to = join(folder, await nameFor(folder, name));
  try {
    await rename(at, to);
  } catch (error) {
    // Nothing takes its place now.
    await putBack(before).catch(() => {});
    throw error;
  }
  replaced.push(...before);
  return plainPath(to);
}

/** What can move. `far`: those on another disk, which only a copy gets there. `replaced`: as in `settle`. */
export type Move = {
  from: string[];
  folder: string;
  same?: SameName | undefined;
  far: ReadonlySet<string>;
  replaced: Gone[];
};

/** Nothing is done yet. `there`: names that need an answer first. */
async function planMove(paths: string[], to: string, same?: SameName): Promise<Move & { there: string[] }> {
  const folder = rooted(to);
  if (isWithin(folder, paths)) throw new Error("A folder cannot go into itself");
  const { dev } = await stat(folder).catch(() => {
    throw new Error("This folder is gone");
  });
  const from: string[] = [];
  const far = new Set<string>();
  for (const path of paths.map(rooted)) {
    const about = await lstat(path).catch(() => undefined);
    if (!about) throw new Error(`This is not there any more. ${basename(path)}`);
    if (await isRightIn(path, folder)) continue;
    if (same === "replace") await keepsItself(path, folder);
    from.push(path);
    if (about.dev !== dev) far.add(path);
  }
  if (same === "replace") mayReplace();
  const names = from.map((path) => basename(path));
  return { from, folder, same, far, replaced: [], there: same === undefined ? await sameNames(folder, names) : [] };
}

/**
 * Moves one after the other, and puts into `made` where each is then. `bring` copies one of another disk and gives it
 * its place: what was there, here or by its name, goes only once all of it has come.
 */
export async function moveAll(
  { from, folder, same, far, replaced }: Move,
  made: string[],
  bring?: (path: string, how: SameName | undefined) => Promise<string | undefined>,
  signal?: AbortSignal,
): Promise<void> {
  /** Of those that were moved. The names are the same to a Mac if only their letters are larger. */
  const taken = new Set<string>();
  for (const path of from) {
    signal?.throwIfAborted();
    const name = basename(path);
    // Two of these may have the same name, and are not to replace each other.
    const how = taken.has(plain(name)) ? "both" : same;
    try {
      const at = await (bring && far.has(path) ? bring(path, how) : settle(path, folder, how, replaced));
      if (at === undefined) continue;
      made.push(at);
      taken.add(plain(name));
    } catch (error) {
      const why = refused(error, name);
      if (made.length === 0) throw why;
      const told = `${why.message}. ${made.length} of ${from.length} were moved before that`;
      throw new Error(told, { cause: error });
    }
  }
}

/** Without `same` nothing is done where a name is there already. `begin`: does one that takes as long as a copy. */
export async function moveOnDisk(
  paths: string[],
  to: string,
  same: SameName | undefined,
  begin: (move: Move) => void,
): Promise<{ same: string[]; made: string[]; replaced: Gone[]; comes?: true }> {
  const { there, ...move } = await planMove(paths, to, same);
  const { replaced } = move;
  if (there.length > 0) return { same: there, made: [], replaced };
  const made: string[] = [];
  let far = move.far;
  if (far.size === 0)
    try {
      await moveAll(move, made);
      return { same: [], made, replaced };
    } catch (error) {
      // Linux can have two places on one disk that nothing moves between.
      if (made.length > 0 || codeOf((error as Error).cause) !== "EXDEV") throw error;
      far = new Set(move.from);
    }
  if (!hasTrash()) throw new Error("This computer has no Trash for what goes to another disk. Copy it there");
  begin({ ...move, far });
  return { same: [], made, replaced, comes: true };
}

/** Deletes what Veynode itself has made there, and nothing else. */
export async function removeComing(path: string): Promise<void> {
  if (!basename(path).startsWith(COMING)) throw new Error("This is not Veynode's to delete");
  await removeAll(path);
}
/**
 * Not `rm`: on a disk where a Mac keeps a file "._a" with each "a", that one is gone with the other, and `rm` of Bun
 * then ends without a word and leaves the rest.
 */
async function removeAll(path: string): Promise<void> {
  const unlessGone = (error: unknown) => {
    if (codeOf(error) !== "ENOENT") throw error;
    return [];
  };
  for (const entry of await readdir(path, { withFileTypes: true }).catch(unlessGone)) {
    const at = join(path, entry.name);
    await (entry.isDirectory() ? removeAll(at) : unlink(at).catch(unlessGone));
  }
  await rmdir(path).catch(unlessGone);
}

/** All that is in these, each folder before what is in it. `isHere`: they stay on this computer. */
export async function walkDisk(paths: string[], isHere = false): Promise<DiskTree> {
  const items: DiskItem[] = [];
  let left = 0;
  const add = async (at: string, path: string, isBeside: boolean): Promise<void> => {
    const about = await lstat(at).catch((error: unknown) => {
      throw refused(error, basename(at));
    });
    if (items.length === MOST_ITEMS) throw new Error("These are too many files at once. Pack them into one first");
    const { mode, mtimeMs } = about;
    const known = { path, bytes: 0, version: versionOf(about), mode: mode & 0o777, changed: Math.round(mtimeMs) };
    if (about.isSymbolicLink()) return void items.push({ ...known, is: "link", link: await readlink(at) });
    const isFile = about.isFile();
    if (!isFile && !about.isDirectory()) return void left++;
    const extras = extrasOf(at, isHere);
    if (isFile) return void items.push({ ...known, ...extras, is: "file", bytes: about.size });
    items.push({ ...known, ...extras, is: "folder" });
    const names = await readdir(at).catch((error: unknown) => {
      throw refused(error, basename(at));
    });
    for (const name of isBeside ? withoutBeside(names) : names)
      if (!isComing(name)) await add(join(at, name), `${path}/${name}`, isBeside);
  };
  for (const path of paths) await add(rooted(path), basename(rooted(path)), keepsBeside(path));
  return { items, left };
}

/** Some of a file that is still this version, from its beginning to its end. `isFork`: of its resource fork. */
export async function readPiece({ path, version, from, bytes, isFork }: Piece): Promise<Uint8Array> {
  const at = rooted(path);
  const file = await open(isFork ? forkOf(at) : at, "r").catch((error: unknown) => {
    throw refused(error, basename(path));
  });
  try {
    const about: Stats = await file.stat();
    const whole = isFork ? await lstat(at) : about;
    if (!whole.isFile() || versionOf(whole) !== version)
      throw new Error(`This was changed while it was copied. ${basename(path)}`);
    const into = new Uint8Array(Math.min(bytes, about.size - from));
    for (let at = 0; at < into.length;) {
      const { bytesRead } = await file.read(into, at, into.length - at, from + at);
      if (bytesRead === 0) throw new Error(`This was changed while it was copied. ${basename(path)}`);
      at += bytesRead;
    }
    return into;
  } finally {
    await file.close();
  }
}
