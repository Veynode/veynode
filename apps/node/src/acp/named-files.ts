import { filesIn, isWhole, type SessionEvent } from "@veynode/protocol";
import { statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { isElsewhere } from "../bench/elsewhere";
import { findFiles, repositoryOf } from "../bench/files";
import { isWindows, plainPath } from "../programs";
import type { Log } from "./log";
import { callIn, parentOf } from "./outline";

/** So many of the last places are looked at, and so many repositories are searched. */
const MOST_PLACES = 300;
const MOST_SEARCHED = 8;
/** A path in a command: from the root, from the home folder, or out of the folder it runs in. */
const PATH = isWindows
  ? /(?<![\p{L}\p{N}._+@%~/:-])(?:~|\.\.(?:\/\.\.)*|[a-z]:)(?:\/[\p{L}\p{N}._+@%~-]+)+/giu
  : /(?<![\p{L}\p{N}._+@%~/:-])(?:~|\.\.(?:\/\.\.)*)?(?:\/[\p{L}\p{N}._+@%~-]+)+/gu;

/** All of the way to what is written so in this folder. */
const wayTo = (cwd: string, written: string) =>
  plainPath(resolve(cwd, plainPath(written).replace(/^~(?=\/)/, homedir())));
const isFile = (path: string) => {
  try {
    return statSync(path).isFile();
  } catch {
    // Nothing is there, or a file is where a folder would be.
    return false;
  }
};
const endsWith = (path: string, name: string) => path === name || path.endsWith(`/${name}`);

/** The files the agent has linked to in what it said, or has in backticks, as it wrote them. Either may have come in pieces. */
export function namedIn(log: Log): string[] {
  // A Markdown link needs ](, possibly split between two chunks. Inline code needs a backtick.
  if (log.last(["bracket", "backtick"]) === undefined) return [];
  /** By who said it: a subagent may say something while the agent does. */
  const said = new Map<string | undefined, string>();
  for (const { update } of log.only(["words"]) as Generator<Extract<SessionEvent, { type: "update" }>>)
    if (update.sessionUpdate === "agent_message_chunk" && update.content.type === "text") {
      const parent = parentOf(update);
      said.set(parent, (said.get(parent) ?? "") + update.content.text);
    }
  return [...said.values()].flatMap(filesIn);
}

/** Whether one of these names means this file, as it is written. */
export const isNamed = (names: string[], cwd: string, path: string): boolean =>
  names.some((name) => wayTo(cwd, name) === path);

/** The files and folders that the agent's calls were about, the last one first, also those outside the chat's folder. */
export function* placesIn(log: Log, cwd: string, from = 0): Generator<string> {
  const seen = new Set<string>();
  let count = 0;
  for (const event of log.recent("place", from)) {
    const call = callIn(event);
    if (!call) continue;
    const input = (call.rawInput ?? {}) as Record<string, unknown>;
    const paths: string[] = [];
    for (const said of Object.values(typeof input === "object" ? input : {})) {
      const words = Array.isArray(said) ? said.join(" ") : said;
      if (typeof words === "string") for (const [path] of plainPath(words).matchAll(PATH)) paths.push(path);
    }
    for (const { path } of call.locations ?? []) paths.push(path);
    // Last mention wins within a call as well as across calls.
    for (let i = paths.length - 1; i >= 0; i--) {
      const path = wayTo(cwd, paths[i]!);
      if (seen.has(path)) continue;
      seen.add(path);
      if (isElsewhere(path)) continue;
      yield path;
      if (++count === MOST_PLACES) return;
    }
  }
}

/**
 * Where a file is that the agent calls by its name, or by a path from some folder: it may work in another repository or
 * worktree than the chat's folder, and then says `rfb.test.ts` or `src/rfb.test.ts`. Undefined: nowhere.
 */
export async function whereIs(log: Log, cwd: string, written: string): Promise<string | undefined> {
  const here = wayTo(cwd, written);
  const plain = plainPath(written);
  if (isWhole(plain) || /^(?:~|\.\.)\//.test(plain)) return here;
  const name = plain.replace(/^(?:\.\/)+/, "");
  if (name.includes("/") && isFile(here)) return here;
  const places: string[] = [];
  for (const path of placesIn(log, cwd)) {
    if (endsWith(path, name) && isFile(path)) return path;
    places.push(path);
  }
  if (isFile(here)) return here;

  const search = async (folder: string) => {
    const { paths } = await findFiles(folder, name).catch(() => ({ paths: [] }));
    const found = paths.find((path) => endsWith(path, name));
    return found === undefined ? undefined : `${folder}/${found}`;
  };
  const own = await search(cwd);
  if (own !== undefined) return own;

  const tops = new Set<string>();
  for (const place of places) {
    const top = repositoryOf(place);
    // From where it worked up to the top of that repository. Outside of one there is no telling where to stop.
    for (let folder = place; ; folder = dirname(folder)) {
      if (isFile(join(folder, name))) return plainPath(join(folder, name));
      if (top === undefined || folder === top) break;
    }
    if (top !== undefined && top !== cwd) tops.add(top);
  }
  for (const top of [...tops].slice(0, MOST_SEARCHED)) {
    const found = await search(top);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** Whether `whereIs` may have led here: the agent named a file so, and worked in this folder or repository. */
export function isWhereItWorked(log: Log, names: string[], cwd: string, path: string): boolean {
  if (!names.some((name) => endsWith(path, plainPath(name).replace(/^(?:\.\/)+/, "")))) return false;
  const top = repositoryOf(dirname(path));
  for (const place of placesIn(log, cwd))
    if (path === place || path.startsWith(`${place}/`) || (top !== undefined && repositoryOf(place) === top))
      return true;
  return false;
}
