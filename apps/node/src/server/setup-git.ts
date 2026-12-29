import type { PackedProject } from "@veynode/protocol";
import { existsSync, lstatSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { mkdir, rename, rmdir, stat } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

import { versionOf } from "../bench/file";
import { plainPath } from "../programs";
import { ask, branchOf, git, hiddenIn, mustFit, pointersIn, withSnapshot } from "./moving-git";

/** A repository of many GB takes its time. */
const LONG_MS = 60 * 60_000;
/** Of the list of what Git is not to look at. */
const MOST_EXCLUDE = 64 * 1024;
const MOST_NAMED = 20;

/** So nothing runs that a repository, or this computer for all of them, has for such a time. */
const QUIET = ["-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false", "-c", "core.logAllRefUpdates=false"];
/** What Git LFS keeps elsewhere is not asked for: that may need a sign-in. */
const ENV = { GIT_LFS_SKIP_SMUDGE: "1" };
const quiet = (top: string, args: string[], input?: string) =>
  git(top, [...QUIET, ...args], { env: ENV, ms: LONG_MS, ...(input !== undefined && { input }) });

const linesOf = (text: string) => text.split("\n").filter(Boolean);

/** The settings that stand in a repository itself, not those that this computer has for all. */
async function settingsOf(top: string, names: string): Promise<[string, string][]> {
  const { out } = await ask(top, ["config", "--local", "--null", "--get-regexp", names]);
  return out.split("\0").flatMap((one): [string, string][] => {
    const at = one.indexOf("\n");
    return at === -1 ? [] : [[one.slice(0, at), one.slice(at + 1)]];
  });
}

/**
 * The address of a remote without what lets somebody in: a password or a token may stand in it. Undefined for one that
 * would run a program, or that cannot be read.
 */
export function withoutSecret(url: string): string | undefined {
  // oxlint-disable-next-line no-control-regex
  if (url === "" || url.startsWith("-") || /[\u0000-\u001f\u007f]/.test(url)) return undefined;
  // `ext::sh -c …` and the like.
  if (/^[a-z0-9+.-]+::/i.test(url)) return undefined;
  const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(url)?.[1]?.toLowerCase();
  if (scheme === undefined) return /^[^/@]*:[^/]*@/.test(url) ? undefined : url;
  if (scheme === "file") return url;
  let read: URL;
  try {
    read = new URL(url);
  } catch {
    return undefined;
  }
  const isSsh = /^(?:git\+)?ssh$/.test(scheme);
  if (!url.includes("@") && !read.search && !read.hash) return url;
  read.password = "";
  // With a key the name is only which account it is, as `git` in `ssh://git@github.com`.
  if (!isSsh) read.username = "";
  read.search = "";
  read.hash = "";
  // A scheme of its own is not taken apart everywhere.
  return read.host.includes("@") || (read.host === "" && url.includes("@")) ? undefined : read.href;
}

const isName = (name: string) =>
  // oxlint-disable-next-line no-control-regex
  /^[^\s~^:?*[\\\u0000-\u001f\u007f-][^\s~^:?*[\\\u0000-\u001f\u007f]*$/.test(name) && !name.includes("..");
/** It only writes where the branches of remotes are kept. */
const FETCHES = /^\^?\+?refs\/[^\s:]+(?::refs\/(?:remotes|tags)\/[^\s:]+)?$/;

/** Of these settings those that say where a repository comes from, and nothing that runs or gets somebody in. */
export function safeSettings(all: [string, string][]): [string, string][] {
  const remotes = new Set<string>();
  const safe: [string, string][] = [];
  for (const [name, value] of all) {
    const [, remote, what] = /^remote\.(.+)\.(url|pushurl|fetch)$/s.exec(name) ?? [];
    if (remote === undefined || !isName(remote)) continue;
    const kept = what === "fetch" ? (FETCHES.test(value) ? value : undefined) : withoutSecret(value);
    if (kept === undefined) continue;
    safe.push([name, kept]);
    if (what === "url") remotes.add(remote);
  }
  const known = safe.filter(([name]) => remotes.has(name.slice("remote.".length, name.lastIndexOf("."))));
  for (const [name, value] of all) {
    const [, branch, what] = /^branch\.(.+)\.(remote|merge)$/s.exec(name) ?? [];
    // Instead of the name of a remote there may be an address, with a password in it.
    const isKnown = what === "remote" ? value === "." || remotes.has(value) : /^refs\/[^\s:]+$/.test(value);
    if (branch !== undefined && isName(branch) && isKnown) known.push([name, value]);
    // oxlint-disable-next-line no-control-regex
    if (/^user\.(?:name|email)$/.test(name) && !/[\u0000-\u001f]/.test(value)) known.push([name, value]);
  }
  return known;
}

/** Where what is sent is found among the names of a bundle. */
const refOf = (id: string) => `refs/veynode/${id}`;

/** Packs all of a repository into `file`: its branches and tags, pushed or not, and what is not committed if `changes`. */
export async function packAll(
  top: string,
  file: string,
  { id, changes }: { id: string; changes: boolean },
): Promise<PackedProject> {
  const [format, isShallow, isPartial] = await Promise.all([
    git(top, ["rev-parse", "--show-object-format"]),
    git(top, ["rev-parse", "--is-shallow-repository"]),
    ask(top, ["config", "--get-regexp", String.raw`^(extensions\.partialclone|remote\..*\.promisor)$`]),
  ]);
  if (isPartial.code === 0)
    throw new Error(
      "This copy does not have all of its history: Git gets the rest when it needs it. Clone it instead.",
    );
  const shallow = isShallow === "true" ? await pathIn(top, "shallow") : undefined;
  const config = safeSettings(await settingsOf(top, "^(remote|branch|user)\\."));
  const packed = async (head: string, commit: string | undefined): Promise<PackedProject> => {
    const which = ["--branches", "--tags", "--remotes", "HEAD", ...(commit === undefined ? [] : [refOf(id)])];
    rmSync(file, { force: true });
    await quiet(top, ["bundle", "create", "--quiet", file, ...which]);
    const about = await stat(file);
    return {
      ...{ path: plainPath(file), version: versionOf(about), bytes: about.size, head, format, config },
      size: await sizeOf(top, commit ?? head),
      branch: await branchOf(top),
      ...(commit !== undefined && { changes: commit }),
      shallow: shallow === undefined ? [] : linesOf(readFileSync(shallow, "utf8")),
      heads: await headsOf(top, config),
      exclude: await excludeOf(top),
      left: await leftBehind(top),
    };
  };
  if (!changes) return await packed(await git(top, ["rev-parse", "HEAD"]), undefined);
  const snapshot = async ({ head, tree, env }: { head: string; tree: string; env: Record<string, string> }) => {
    if (tree === (await git(top, ["rev-parse", `${head}^{tree}`]))) return await packed(head, undefined);
    const commit = await git(top, ["commit-tree", tree, "-p", head, "-m", "On its way to another computer"], { env });
    try {
      await git(top, ["update-ref", refOf(id), commit]);
      return await packed(head, commit);
    } finally {
      await ask(top, ["update-ref", "-d", refOf(id)]).catch(() => {});
    }
  };
  return await withSnapshot(top, snapshot, { most: Infinity, ms: LONG_MS });
}

const pathIn = (top: string, name: string) => git(top, ["rev-parse", "--path-format=absolute", "--git-path", name]);

/** Of all files of a commit, once they are laid out. */
async function sizeOf(top: string, commit: string): Promise<number> {
  const files = linesOf(await git(top, ["ls-tree", "-r", "--long", commit], { ms: LONG_MS }));
  return files.reduce((sum, line) => sum + (Number(line.split(/\s+/, 4)[3]) || 0), 0);
}

async function headsOf(top: string, config: [string, string][]): Promise<Record<string, string>> {
  const heads: Record<string, string> = {};
  for (const [name] of config) {
    const remote = /^remote\.(.+)\.url$/s.exec(name)?.[1];
    if (remote === undefined || remote in heads) continue;
    const { code, out } = await ask(top, ["symbolic-ref", "--quiet", `refs/remotes/${remote}/HEAD`]);
    if (code === 0) heads[remote] = out.trim();
  }
  return heads;
}

async function excludeOf(top: string): Promise<string | undefined> {
  const file = await pathIn(top, "info/exclude");
  const about = lstatSync(file, { throwIfNoEntry: false });
  if (!about?.isFile() || about.size > MOST_EXCLUDE) return undefined;
  const text = readFileSync(file, "utf8");
  return linesOf(text).some((line) => !line.startsWith("#")) ? text : undefined;
}

/** In words. What Git ignores nobody expects. */
async function leftBehind(top: string): Promise<string[]> {
  const stashes = linesOf((await ask(top, ["stash", "list", "--format=%gd"])).out).length;
  const stashed = stashes === 1 ? ["1 stash"] : stashes > 1 ? [`${stashes} stashes`] : [];
  return [...someOf(await hiddenIn(top)), ...stashed];
}

export function someOf(all: string[]): string[] {
  const more = all.length - MOST_NAMED;
  return more > 1 ? [...all.slice(0, MOST_NAMED), `${more} more like these`] : all;
}

/** By which a folder is known that was laid out, but of which that is not written down yet. */
const MARK = "veynode.setup";

/** Whether this is what came with that `id`. */
export const isLaidOut = async (folder: string, id: string): Promise<boolean> =>
  existsSync(join(folder, ".git")) && (await ask(folder, ["config", "--local", MARK])).out.trim() === id;
export const isKnownNow = async (folder: string): Promise<void> => {
  await ask(folder, ["config", "--local", "--remove-section", "veynode"]);
};

type Place = { folder: string; coming: string; file: string; id: string; signal: AbortSignal };

/**
 * Makes `folder` of what was packed: beside it first, so that it is there whole or not at all. An empty folder may be in
 * its place, and nothing else. `coming`: where it is made. What is left there of the last time goes.
 */
export async function layOut(place: Place, packed: PackedProject): Promise<{ left: string[] }> {
  const { coming, folder } = place;
  rmSync(coming, { recursive: true, force: true });
  try {
    await make(place, packed);
    place.signal.throwIfAborted();
    // Fails when there is something in it by now.
    await rmdir(folder).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw new Error(`There is something in ${folder} now. Empty it, or move it away.`);
    });
    await rename(coming, folder);
  } catch (error) {
    rmSync(coming, { recursive: true, force: true });
    throw error;
  }
  return { left: someOf((await pointersIn(folder)).map((path) => `${path} (which Git LFS keeps)`)) };
}

async function make({ coming, file, id }: Place, packed: PackedProject): Promise<void> {
  const { head, changes, branch, format, shallow, heads, exclude } = packed;
  await mkdir(coming, { recursive: true });
  const isOnBranch = branch !== "" && (await ask(coming, ["check-ref-format", "--branch", branch])).code === 0;
  const first = isOnBranch ? branch : "main";
  await quiet(coming, ["init", "--quiet", "--template=", `--object-format=${format}`, `--initial-branch=${first}`]);
  const own = join(coming, ".git");
  if (shallow.length > 0) writeFileSync(join(own, "shallow"), shallow.map((one) => `${one}\n`).join(""));
  if (exclude !== undefined) {
    await mkdir(join(own, "info"), { recursive: true });
    writeFileSync(join(own, "info", "exclude"), exclude);
  }
  const mine = refOf(id);
  const names = ["heads", "tags", "remotes"].map((kind) => `+refs/${kind}/*:refs/${kind}/*`);
  const sent = [`HEAD:${mine}-head`, ...(changes === undefined ? [] : [`${mine}:${mine}`])];
  const how = ["--quiet", "--no-tags", "--update-head-ok", "--no-write-fetch-head", "--no-auto-maintenance"];
  await quiet(coming, ["fetch", ...how, file, ...names, ...sent]);
  if ((await git(coming, ["rev-parse", `${mine}-head`])) !== head) throw new Error("What came is not what was packed");
  await mustFit(coming, changes ?? head);
  if (!isOnBranch) await quiet(coming, ["update-ref", "--no-deref", "HEAD", head]);
  await quiet(coming, ["reset", "--quiet", "--hard", changes ?? head]);
  if (changes !== undefined) await quiet(coming, ["reset", "--quiet", "--mixed", head]);
  for (const ref of [mine, `${mine}-head`]) await quiet(coming, ["update-ref", "-d", ref]);
  // Also here: the other computer may have another version.
  const settings = safeSettings(packed.config);
  for (const [name, value] of settings) await quiet(coming, ["config", "--local", "--add", name, value]);
  for (const [remote, to] of Object.entries(heads))
    if (isName(remote) && to.startsWith(`refs/remotes/${remote}/`) && isName(to))
      await quiet(coming, ["symbolic-ref", `refs/remotes/${remote}/HEAD`, to]);
  await quiet(coming, ["config", "--local", MARK, id]);
}

/** What a repository takes on the disk, in bytes: about so much comes over the line. */
export async function packedSize(top: string): Promise<number> {
  const said = await git(top, ["count-objects", "-v"]);
  const inKb = (name: string) => Number(new RegExp(`^${name}: (\\d+)$`, "m").exec(said)?.[1] ?? 0);
  return (inKb("size") + inKb("size-pack")) * 1024;
}

/** Where it is while it is made: hidden, and the same when it is made once more. */
export const comingBeside = (folder: string, prefix: string, id: string): string =>
  join(dirname(folder), `${prefix}${id.slice(0, 8)}`);

export const isEmptyFolder = (folder: string): boolean =>
  lstatSync(folder, { throwIfNoEntry: false })?.isDirectory() === true && readdirSync(folder).length === 0;

/** Of a folder, for a project: one without files of its own is called `shop.git`. */
export const nameOf = (main: string): string => basename(main).replace(/(.)\.git$/, "$1");
