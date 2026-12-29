import { readdir, readFile, rename, stat, unlink } from "node:fs/promises";
import { homedir, userInfo } from "node:os";
import { basename, dirname, join, parse } from "node:path";

import { answerOf, find, isWindows } from "../programs";
import { isThere, isWithin, refused, rooted } from "./on-disk";

/**
 * What went to the Trash. `at`: where it is in there, if the system lets that be known: from there it can come back.
 * `note`: what the system keeps beside it to know that itself.
 */
export type Gone = { from: string; at?: string | undefined; note?: string | undefined };

export const hasTrash = () => process.platform === "darwin" || isWindows || !!find("gio");

/** The system's own way, so that the person finds it there and can put it back. It says where each is, or what went wrong. */
const MAC_TRASH = `function run(paths) {
  ObjC.import("Foundation");
  const all = [];
  for (const path of paths) {
    const error = $();
    const at = $();
    if (!$.NSFileManager.defaultManager.trashItemAtURLResultingItemURLError($.NSURL.fileURLWithPath(path), at, error))
      return JSON.stringify({ all, why: ObjC.unwrap(error.localizedDescription) });
    all.push(ObjC.unwrap(at.path));
  }
  return JSON.stringify({ all });
}`;
/** On what can be unplugged, or is on another computer, Windows has no Recycle Bin and would delete for good. */
const WINDOWS_TRASH = `$ErrorActionPreference = "Stop"
Add-Type -AssemblyName Microsoft.VisualBasic
[Console]::InputEncoding = [Text.Encoding]::UTF8
$paths = [Console]::In.ReadToEnd() | ConvertFrom-Json
foreach ($path in $paths) {
  if (([IO.DriveInfo][IO.Path]::GetPathRoot($path)).DriveType -ne "Fixed") { exit 3 }
}
foreach ($path in $paths) {
  if (Test-Path -LiteralPath $path -PathType Container) {
    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($path, "OnlyErrorDialogs", "SendToRecycleBin")
  } else {
    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($path, "OnlyErrorDialogs", "SendToRecycleBin")
  }
}`;
/** So many paths fit into one command. */
const AT_ONCE = 100;
const TRASH_MS = 60_000;

/** Not a whole disk, nor the home folder or what that is in. */
export const mayTrash = (path: string, home = homedir()): boolean => path !== dirname(path) && !isWithin(home, [path]);

/** Puts all of these into the Trash, or none. Where there is none it fails: nothing is ever deleted for good. */
export async function trash(paths: string[]): Promise<Gone[]> {
  const all = paths.map(rooted);
  for (const path of all) {
    if (!mayTrash(path)) throw new Error("This cannot go to the Trash");
    if (!(await isThere(path))) throw new Error(`This is not there any more. ${basename(path)}`);
  }
  const gone: Gone[] = [];
  for (let at = 0; at < all.length; at += AT_ONCE) {
    const some = all.slice(at, at + AT_ONCE);
    const { why, ...now } = await (process.platform === "darwin" ? trashOnMac(some) : trashWithNotes(some));
    gone.push(...now.gone);
    if (why === undefined) continue;
    // Those before it went already.
    const back = gone.filter((one) => one.at !== undefined);
    await putBack(back).catch(() => {
      throw new Error(`${why}. ${back.length} of ${all.length} are in the Trash`);
    });
    throw new Error(why);
  }
  return gone;
}

/** `why`: not all went, and `gone` are those that did. */
type Tried = { gone: Gone[]; why?: string | undefined };

async function trashOnMac(paths: string[]): Promise<Tried> {
  const command = ["/usr/bin/osascript", "-l", "JavaScript", "-e", MAC_TRASH, ...paths];
  const said = await answerOf(command, process.env, TRASH_MS);
  if (said?.code !== 0) throw new Error("This could not go to the Trash");
  const { all, why } = JSON.parse(said.out) as { all: string[]; why?: string };
  return { gone: all.map((at, i) => ({ from: paths[i]!, at })), why };
}

/** Windows and Linux do not say where it is then, but write a note about each. */
async function trashWithNotes(paths: string[]): Promise<Tried> {
  const folders = [...new Set((await Promise.all(paths.map(noteFolders))).flat())];
  const before = new Set((await Promise.all(folders.map(notesIn))).flat());
  let why: string | undefined;
  if (isWindows) {
    const command = ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", WINDOWS_TRASH];
    const said = await answerOf(command, process.env, TRASH_MS, { input: JSON.stringify(paths) });
    if (said?.code === 3) throw new Error("This disk has no Recycle Bin. Delete it in the Explorer");
    if (said?.code !== 0) why = "This could not go to the Recycle Bin";
  } else {
    const gio = find("gio");
    if (!gio) throw new Error("This computer has no Trash. Delete it in a terminal");
    const said = await answerOf([gio, "trash", "--", ...paths], process.env, TRASH_MS);
    if (said?.code !== 0) why = said?.text.trim() || "This could not go to the Trash";
  }
  return { gone: await sinceThen(paths, folders, before), why };
}

/** What the notes say that were not there `before`. One that says nothing of a path leaves it unknown. */
export async function sinceThen(paths: string[], folders: string[], before: ReadonlySet<string>): Promise<Gone[]> {
  const notes = (await Promise.all(folders.map(notesIn))).flat().filter((note) => !before.has(note));
  const known = new Map<string, Gone>();
  for (const note of notes) {
    const about = aboutNote(note, await readFile(note).catch(() => Buffer.alloc(0)));
    if (about && (await isThere(about.at))) known.set(alike(about.from), { ...about, note });
  }
  return paths.map((from) => ({ ...known.get(alike(from)), from }));
}
const alike = (path: string) => (isWindows ? path.toLowerCase() : path);

const isNote = (name: string) => (name.startsWith("$I") || name.endsWith(".trashinfo")) && !name.startsWith(".");
const notesIn = async (folder: string): Promise<string[]> =>
  (await readdir(folder).catch(() => [])).filter(isNote).map((name) => join(folder, name));

/** Where the system may write about it: in the home folder, or on the disk that it is on. */
async function noteFolders(path: string): Promise<string[]> {
  if (isWindows) {
    const bin = join(parse(path).root, "$Recycle.Bin");
    // One for each person. Those of others cannot be read.
    return (await readdir(bin).catch(() => [])).map((name) => join(bin, name));
  }
  const { uid } = userInfo();
  const top = await topOf(path);
  const own = process.env.XDG_DATA_HOME || join(homedir(), ".local/share");
  return [join(own, "Trash"), join(top, ".Trash", String(uid)), join(top, `.Trash-${uid}`)].map((bin) =>
    join(bin, "info"),
  );
}

/** Where the disk begins that this is on. */
async function topOf(path: string): Promise<string> {
  let at = dirname(path);
  const { dev } = await stat(at);
  while (at !== dirname(at) && (await stat(dirname(at))).dev === dev) at = dirname(at);
  return at;
}

/** Of a note of Windows, `$Iabc.txt` beside `$Rabc.txt`, or one of Linux, `info/a.trashinfo` for `files/a`. */
export function aboutNote(note: string, text: Buffer): { from: string; at: string } | undefined {
  const [folder, name] = [dirname(note), basename(note)];
  if (name.startsWith("$I")) {
    // Its version, a size and a time, each 8 bytes long. Since Windows 10 the length of the path comes before it.
    if (text.length < 28) return undefined;
    const from = text.subarray(text.readBigInt64LE(0) === 1n ? 24 : 28).toString("utf16le");
    return { from: from.replace(/\0.*$/s, ""), at: join(folder, `$R${name.slice(2)}`) };
  }
  const written = /^Path=(.*)$/m.exec(text.toString())?.[1];
  if (written === undefined) return undefined;
  try {
    const path = decodeURIComponent(written);
    const bin = dirname(folder);
    // On another disk it is from where that begins: `.Trash-1000` is right in there, `.Trash/1000` one further down.
    const top = basename(dirname(bin)) === ".Trash" ? dirname(dirname(bin)) : dirname(bin);
    return {
      from: path.startsWith("/") ? path : join(top, path),
      at: join(bin, "files", name.slice(0, -".trashinfo".length)),
    };
  } catch {
    return undefined;
  }
}

/** Each to where it was. Before the first one it is certain that nothing is in the way of any. */
export async function putBack(gone: Gone[]): Promise<void> {
  for (const { from, at } of gone) {
    const name = basename(from);
    if (at === undefined || !(await isThere(at))) throw new Error(`This is not in the Trash any more. ${name}`);
    if (await isThere(from)) throw new Error(`There is something else with this name by now. ${name}`);
    if (!(await isThere(dirname(from)))) throw new Error(`The folder it was in is gone. ${name}`);
  }
  for (const { from, at, note } of gone) {
    await rename(at!, from).catch((error: unknown) => {
      throw refused(error, basename(from));
    });
    if (note !== undefined) await unlink(note).catch(() => {});
  }
}

/** What pages put into the Trash, each by an id of theirs. After a restart nobody knows it any more. */
const kept = new Map<string, { gone: Gone[]; isBack?: true }>();
const MOST_KEPT = 500;

/** `canReturn`: `returnKept` can bring back all of them. */
export function keepGone(id: string, gone: Gone[]): { canReturn: boolean } {
  kept.delete(id);
  kept.set(id, { gone });
  for (const old of kept.keys()) {
    if (kept.size <= MOST_KEPT) break;
    kept.delete(old);
  }
  return { canReturn: gone.every(({ at }) => at !== undefined) };
}

const going = new Map<string, Promise<{ canReturn: boolean }>>();
/** Asked for once more, as the connection went before the answer, it says the same. */
export async function trashKept(id: string, paths: string[]): Promise<{ canReturn: boolean }> {
  const before = kept.get(id);
  if (before) return keepGone(id, before.gone);
  const work = going.get(id) ?? trash(paths).then((gone) => keepGone(id, gone));
  going.set(id, work);
  return await work.finally(() => going.delete(id));
}

export async function returnKept(id: string): Promise<void> {
  const one = kept.get(id);
  if (!one) throw new Error("Veynode was started anew, and does not know any more where this was. It is in the Trash");
  if (one.isBack) return;
  await putBack(one.gone);
  one.isBack = true;
}
