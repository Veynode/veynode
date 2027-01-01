import type { DiskFound } from "@veynode/protocol";
import { readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

import { plainPath } from "../programs";

const MOST_FOUND = 100;
/** So many files and folders are looked at, the nearest first, and for no longer than this. */
const MOST_WALKED = 1_000_000;
const WALK_MS = 8000;
/** So many folders are read at once. One that macOS asks the person about does not keep the others waiting. */
const AT_ONCE = 64;
/** Nobody looks for something in these, and they have more files than all the rest. */
const NEVER_WALKED = new Set(["node_modules", "Library", "AppData", "__pycache__", "target", "venv"]);
/** Whoever has asked waits this long at first for what is found, and then for more of it. */
const FIRST_MS = 300;
const AGAIN_MS = 1000;
/** Other work has its turn after so long. */
const BUSY_MS = 15;

/** As it is compared: macOS may keep a letter and its accent apart. */
export const plain = (text: string) => text.normalize("NFC").toLowerCase();

/** No name has it. */
const BETWEEN = "\0";
/** Behind the name of a folder. */
const FOLDER = "/";
/**
 * What is in a folder. The names are one string, as a home folder may have a million of them, which as strings of their
 * own would take ten times the memory. `plain`: the same as they are compared.
 */
type Listed = { path: string; names: string; plain: string };
/** `cut`: it ended before all was seen. */
type Walk = {
  root: string;
  listed: Listed[];
  isOver: boolean;
  cut: boolean;
  ended: Promise<void>;
  /** Folders are only appended. Keep the best matches so far for the last query. */
  previous?: { query: string; length: number; found: Found[]; count: number };
};

/** While the person types, each letter asks again: the disk is read once for all of them, and that is soon forgotten. */
const KEPT_MS = 10_000;
let lastWalk: Walk | undefined;

function walkFrom(root: string, most: number): Walk {
  if (lastWalk?.root === root) return lastWalk;
  const walk: Walk = { root, listed: [], isOver: false, cut: false, ended: Promise.resolve() };
  walk.ended = readNames(walk, most);
  lastWalk = walk;
  void walk.ended.then(() =>
    setTimeout(() => {
      if (lastWalk === walk) lastWalk = undefined;
    }, KEPT_MS).unref(),
  );
  return walk;
}

/** The names of what is in its root and in the folders inside, the nearest first. */
function readNames(walk: Walk, most: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  const folders = [walk.root];
  let [next, reading, seen] = [0, 0, 0];
  const end = (cut: boolean) => {
    clearTimeout(timer);
    walk.isOver = true;
    walk.cut = cut;
    resolve();
  };
  const timer = setTimeout(() => end(true), WALK_MS);
  const read = async (path: string) => {
    // One that may not be read has nothing for the person either.
    const entries = await readdir(path, { withFileTypes: true }).catch(() => []);
    reading--;
    if (walk.isOver) return;
    seen += entries.length;
    const names: string[] = [];
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const isFolder = entry.isDirectory();
      names.push(isFolder ? entry.name + FOLDER : entry.name);
      if (isFolder && !NEVER_WALKED.has(entry.name)) folders.push(join(path, entry.name));
    }
    if (names.length > 0) {
      const all = names.join(BETWEEN);
      walk.listed.push({ path, names: all, plain: plain(all) });
    }
    goOn();
  };
  const goOn = () => {
    if (next === folders.length && reading === 0) return end(false);
    if (seen >= most) return end(true);
    while (reading < AT_ONCE && next < folders.length) {
      reading++;
      void read(folders[next++]!);
    }
  };
  goOn();
  return promise;
}

type Found = { path: string; folder: boolean; rank: number };
const { compare } = new Intl.Collator("en", { numeric: true });
const order = (a: Found, b: Found) => a.rank - b.rank || a.path.length - b.path.length || compare(a.path, b.path);

/** Insert after ties, as a stable sort of all matches would. */
function keep(found: Found[], entry: Found): void {
  if (found.length === MOST_FOUND && order(entry, found[MOST_FOUND - 1]!) >= 0) return;
  let low = 0;
  let high = found.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (order(entry, found[middle]!) < 0) high = middle;
    else low = middle + 1;
  }
  found.splice(low, 0, entry);
  if (found.length > MOST_FOUND) found.pop();
}

/**
 * What has all of these words in its name, the best first. While the disk is still read it is what was found until now,
 * with `goesOn`: whoever asks `again` then waits a little longer for more.
 */
export async function findOnDisk(
  text: string,
  { root = homedir(), again = false, most = MOST_WALKED } = {},
): Promise<DiskFound> {
  const words = plain(text).split(/\s+/).filter(Boolean);
  const walk = walkFrom(root, most);
  if (!walk.isOver) {
    const waits = Promise.withResolvers<void>();
    const timer = setTimeout(waits.resolve, again ? AGAIN_MS : FIRST_MS);
    await Promise.race([walk.ended, waits.promise]);
    clearTimeout(timer);
  }
  // As it is now: more may come while it is looked through.
  const { isOver, cut, listed } = walk;
  const { length } = listed;
  const query = words.join(" ");
  const previous = walk.previous?.query === query ? walk.previous : undefined;
  const found = previous?.found.slice() ?? [];
  let count = previous?.count ?? 0;
  let since = performance.now();
  for (let at = previous?.length ?? 0; at < length; at++) {
    if (performance.now() - since > BUSY_MS) {
      await new Promise((goOn) => setImmediate(goOn));
      since = performance.now();
    }
    const folder = listed[at]!;
    if (!words.every((word) => folder.plain.includes(word))) continue;
    // Normalization can change the length of a name. Advance through both strings without splitting either.
    let original = 0;
    let prefix: string | undefined;
    let checked = 0;
    for (let start = 0; start < folder.plain.length;) {
      if (++checked % 512 === 0 && performance.now() - since > BUSY_MS) {
        await new Promise((goOn) => setImmediate(goOn));
        since = performance.now();
      }
      const next = folder.plain.indexOf(BETWEEN, start);
      const end = next < 0 ? folder.plain.length : next;
      const last = next < 0 ? folder.names.length : folder.names.indexOf(BETWEEN, original);
      const isFolder = folder.plain[end - 1] === FOLDER;
      const name = folder.plain.slice(start, isFolder ? end - 1 : end);
      if (words.every((word) => name.includes(word))) {
        count++;
        const rank = name === query ? 0 : name.startsWith(words[0]!) ? 1 : 2;
        const called = folder.names.slice(original, isFolder ? last - 1 : last);
        // Directory entries are single path components, so the joined prefix is the same for every match.
        prefix ??= join(folder.path, called).slice(0, -called.length);
        keep(found, { path: prefix + called, folder: isFolder, rank });
      }
      start = end + 1;
      original = last + 1;
    }
  }
  walk.previous = { query, length, found, count };
  return {
    found: found.map(({ path, folder }) => ({ path: plainPath(path), ...(folder && { folder: true as const }) })),
    more: count > MOST_FOUND,
    ...(!isOver && { goesOn: true as const }),
    ...(cut && { cut: true as const }),
  };
}
