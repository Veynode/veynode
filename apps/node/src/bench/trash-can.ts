import type { TrashCan, Trashed } from "@veynode/protocol";
import { lstat, readdir, readFile, rm, unlink } from "node:fs/promises";
import { homedir, userInfo } from "node:os";
import { basename, dirname, join, parse } from "node:path";

import { isWindows } from "../programs";
import { diskPlaces } from "./disks";
import { aboutNote, putBack } from "./trash";

/**
 * One folder of the system with what was thrown away. `mac`: all in it, and `.DS_Store` says where each was, from `top`,
 * where its disk begins. `xdg`: `files`, and a note in `info` about each. `windows`: `$R…`, and a `$I…` about each.
 */
export type Bin = { is: "mac" | "xdg" | "windows"; folder: string; top?: string | undefined };

async function bins(): Promise<Bin[]> {
  const tops = (await diskPlaces())!.disks.map(({ path }) => path);
  // On Windows the disk that the system is on is not one of those.
  if (isWindows) tops.push(parse(homedir()).root);
  const uid = String(userInfo().uid);
  if (process.platform === "darwin")
    return [
      { is: "mac", folder: join(homedir(), ".Trash"), top: "/" },
      ...tops
        .filter((top) => top !== "/")
        .map((top) => ({ is: "mac" as const, folder: join(top, ".Trashes", uid), top })),
    ];
  if (isWindows) {
    const all = await Promise.all(
      tops.map(async (top) => {
        const bin = join(top, "$Recycle.Bin");
        // One for each person. Those of others cannot be read.
        return (await readdir(bin).catch(() => [])).map((name) => ({
          is: "windows" as const,
          folder: join(bin, name),
        }));
      }),
    );
    return all.flat();
  }
  const own = process.env.XDG_DATA_HOME || join(homedir(), ".local/share");
  return [join(own, "Trash"), ...tops.flatMap((top) => [join(top, ".Trash", uid), join(top, `.Trash-${uid}`)])].map(
    (folder) => ({ is: "xdg", folder }),
  );
}

/** More are not told of at once. */
const MOST_TOLD = 500;

/** What is in these, the newest first. `note`: what the system keeps beside it. */
type Found = Trashed & { note?: string | undefined };

async function look(bin: Bin): Promise<{ all: Found[]; closed?: true }> {
  const inside = bin.is === "xdg" ? join(bin.folder, "files") : bin.folder;
  let names: string[];
  try {
    names = await readdir(inside);
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    return code === "EPERM" || code === "EACCES" ? { all: [], closed: true } : { all: [] };
  }
  const item = async (name: string, more: Partial<Found>): Promise<Found[]> => {
    const at = join(inside, name);
    const about = await lstat(at).catch(() => undefined);
    if (!about) return [];
    const what = about.isDirectory() ? { folder: true as const } : { bytes: about.size };
    // Moving it there has changed this.
    return [{ at, name, deleted: Math.round(about.ctimeMs), ...what, ...more }];
  };
  if (bin.is === "mac") {
    const origins = originsIn(await readFile(join(bin.folder, ".DS_Store")).catch(() => Buffer.alloc(0)));
    const all = await Promise.all(
      names
        .filter((name) => name !== ".DS_Store")
        .map((name) => {
          const { folder, was } = origins.get(name.normalize()) ?? {};
          const from = folder === undefined ? undefined : join(bin.top!, folder);
          return item(name, { from, ...(was !== undefined && { name: was }) });
        }),
    );
    return { all: all.flat() };
  }
  const noted = async (note: string): Promise<Found[]> => {
    const text = await readFile(note).catch(() => Buffer.alloc(0));
    const about = aboutNote(note, text);
    if (!about) return [];
    const when =
      bin.is === "windows"
        ? // A time of Windows: in tenths of a microsecond since 1601.
          text.length >= 24
          ? Number(text.readBigUInt64LE(16) / 10_000n) - 11_644_473_600_000
          : undefined
        : Date.parse(/^DeletionDate=(.*)$/m.exec(text.toString())?.[1] ?? "");
    const name = basename(about.from);
    const found = await item(basename(about.at), { name, from: dirname(about.from), note });
    return found.map((one) => ({ ...one, deleted: when || one.deleted }));
  };
  const folder = bin.is === "xdg" ? join(bin.folder, "info") : bin.folder;
  const notes = (await readdir(folder).catch(() => [])).filter((name) =>
    bin.is === "xdg" ? name.endsWith(".trashinfo") : name.startsWith("$I"),
  );
  return { all: (await Promise.all(notes.map((name) => noted(join(folder, name))))).flat() };
}

/** What a `.DS_Store` says of each name: the folder it was in, from where the disk begins, and its name there. */
export function originsIn(store: Buffer): Map<string, { folder?: string; was?: string }> {
  const all = new Map<string, { folder?: string; was?: string }>();
  const text = (at: number, length: number) =>
    Buffer.from(store.subarray(at, at + 2 * length))
      .swap16()
      .toString("utf16le");
  for (const [id, key] of [
    ["ptbL", "folder"],
    ["ptbN", "was"],
  ] as const) {
    const mark = `${id}ustr`;
    for (let at = store.indexOf(mark); at >= 0; at = store.indexOf(mark, at + 1)) {
      // Before it: so many letters, and these, two bytes each.
      let length = 1;
      while (length <= 255 && at >= 2 * length + 4 && store.readUInt32BE(at - 2 * length - 4) !== length) length++;
      if (length > 255 || at < 2 * length + 4 || at + 12 > store.length) continue;
      const value = store.readUInt32BE(at + 8);
      if (at + 12 + 2 * value > store.length) continue;
      const name = text(at - 2 * length, length).normalize();
      all.set(name, { ...all.get(name), [key]: text(at + 12, value) });
    }
  }
  return all;
}

async function everything(where: Bin[]): Promise<{ all: Found[]; closed: boolean }> {
  const looked = await Promise.all(where.map(look));
  const all = looked.flatMap((one) => one.all).sort((a, b) => b.deleted - a.deleted);
  // On a Mac the one of the home folder says whether any can be seen.
  return { all, closed: looked[0]?.closed === true };
}

export async function trashed(where?: Bin[]): Promise<TrashCan> {
  const { all, closed } = await everything(where ?? (await bins()));
  if (closed) return { items: [], closed: true };
  // Where its record is kept is nothing for the page.
  const items = all.slice(0, MOST_TOLD).map((one) => ({ ...one, note: undefined }));
  return { items, ...(all.length > items.length && { more: true }) };
}

/** Only what is in a Trash, and each to where the system says it was. */
export async function restore(at: string[], where?: Bin[]): Promise<void> {
  const { all } = await everything(where ?? (await bins()));
  await putBack(
    at.map((path) => {
      const one = all.find((found) => found.at === path);
      if (!one) throw new Error(`This is not in the Trash any more. ${basename(path)}`);
      if (one.from === undefined) throw new Error(`The system did not keep where this was. ${one.name}`);
      return { from: join(one.from, one.name), at: one.at, note: one.note };
    }),
  );
}

/** For good. A link in there goes, and not what it leads to. */
export async function emptyTrash(where?: Bin[]): Promise<void> {
  const { all, closed } = await everything(where ?? (await bins()));
  if (closed) throw new Error("macOS keeps the Trash closed without Full Disk Access");
  let left = 0;
  for (const { at, note } of all) {
    const isGone = await rm(at, { recursive: true, force: true }).then(
      () => true,
      () => false,
    );
    if (!isGone) left++;
    else if (note !== undefined) await unlink(note).catch(() => {});
  }
  if (left > 0) throw new Error(`${left} of ${all.length} could not be deleted`);
}
