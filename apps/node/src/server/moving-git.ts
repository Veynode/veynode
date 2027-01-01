import {
  closeSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  realpathSync,
  rmSync,
  type Stats,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, join, relative, sep } from "node:path";

import { COMING } from "../bench/disk";
import { askGit, linesOf } from "../bench/git";
import { plain } from "../bench/on-disk";
import { find, plainPath } from "../programs";
import { copiesOf, rootsOf } from "./projects";

/** What goes along with a chat of its files, packed. More is for a remote that both computers know. */
export const MOST_BYTES = 40 * 1024 * 1024;
/** The other computer is asked which of so many of the last commits it has. */
const COMMITS = 200;
const GIT_MS = 120_000;
const LONGEST_NAME = 40;
/** What is being copied into a folder is written to this often at least. Older parts were left by a node that ended. */
const COMING_MS = 10 * 60_000;

const TOO_LARGE = "Too much has changed to send it along. Commit and push it first, and pull it on the other computer.";

/** What is committed by us is only on its way: nobody keeps it. */
const NOBODY = Object.fromEntries(
  ["AUTHOR", "COMMITTER"].flatMap((who) => [
    [`GIT_${who}_NAME`, "Veynode"],
    [`GIT_${who}_EMAIL`, "veynode@localhost"],
  ]),
);

/** `ms`: what somebody waits for is given less time. */
type Asked = { env?: Record<string, string>; input?: string; ms?: number };
/** How all that is asked for one thing is asked. */
export type Asking = Pick<Asked, "env" | "ms">;

export async function ask(folder: string, args: string[], { env, input, ms = GIT_MS }: Asked = {}) {
  if (!find("git")) throw new Error("Git is not installed on this computer");
  const how = { env: { GIT_TERMINAL_PROMPT: "0", LC_ALL: "C", ...env }, input, ms };
  const said = await askGit(folder, ["-c", "core.quotePath=false", ...args], how);
  if (!said) throw new Error("Git did not answer");
  return said;
}

/** What it prints, without the newline at the end. Throws what it says when it fails. */
export async function git(folder: string, args: string[], asked?: Asked): Promise<string> {
  const { code, out, text } = await ask(folder, args, asked);
  if (code !== 0) throw new Error(`Git: ${/^(?:error|fatal): (.+)$/m.exec(text)?.[1] ?? `${args[0]} failed`}`);
  return out.replace(/\r?\n$/, "");
}

/** The repository a folder is in. */
export type Repository = {
  /** Where its files are, and where those of its first worktree are: `top` too when that has none, as a bare one. */
  top: string;
  main: string;
  /** Of the folder in it: with a slash at the end, or empty. */
  within: string;
  /** The commits without a parent, by which it is known on another computer. */
  roots: string[];
};

/** Undefined for a folder that is in none, or in one without a commit. */
export async function repositoryOf(folder: string): Promise<Repository | undefined> {
  if (!existsSync(folder)) return undefined;
  const said = await ask(folder, ["rev-parse", "--show-toplevel", "--show-prefix"]);
  if (said.code !== 0) return undefined;
  const [top = "", within = ""] = said.out.split("\n");
  const roots = top ? await rootsOf(top, GIT_MS) : [];
  if (roots.length === 0) return undefined;
  const [first = ""] = (await git(folder, ["worktree", "list", "--porcelain"])).split("\n\n");
  const main = /^worktree (.*)$/m.exec(first)?.[1] ?? top;
  // Of a submodule, Git names the folder where it keeps the commits.
  const kept = await git(folder, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  return { top, main: /^bare$/m.test(first) || main === kept ? top : main, within, roots };
}

/** The last commits, for the other computer to say which it has. */
export const commitsOf = async (top: string, how?: Asking): Promise<string[]> =>
  linesOf(await git(top, ["rev-list", `--max-count=${COMMITS}`, "HEAD"], how));

/** Which of these commits are here. */
export async function known(top: string, commits: string[], how?: Asking): Promise<string[]> {
  const said = await git(top, ["cat-file", "--batch-check"], { ...how, input: `${commits.join("\n")}\n` });
  return linesOf(said).flatMap((line) => (line.split(" ")[1] === "commit" ? [line.split(" ")[0]!] : []));
}

/** What a folder was like at a time. Two with the same `head` and `tree` have the same in them, but for what Git ignores. */
export type FolderState = {
  head: string;
  /** All of its files, those not committed too. */
  tree: string;
  /** Empty when it is on none. */
  branch: string;
};
/** With an index in which all of that is. */
type Snapshot = FolderState & { env: Record<string, string>; place: string };

/** What Git keeps beside the files while it is in the middle of something. */
const UNDERWAY = {
  MERGE_HEAD: "A merge",
  CHERRY_PICK_HEAD: "A cherry-pick",
  REVERT_HEAD: "A revert",
  "rebase-merge": "A rebase",
  "rebase-apply": "A rebase",
  BISECT_LOG: "A bisect",
};

/** What was begun in a folder and is not finished. That is in no commit and in no file. */
async function underwayIn(top: string, how?: Asking): Promise<string | undefined> {
  const names = Object.keys(UNDERWAY).flatMap((name) => ["--git-path", name]);
  const places = linesOf(await git(top, ["rev-parse", "--path-format=absolute", ...names], how));
  return Object.values(UNDERWAY).find((_, i) => existsSync(places[i]!));
}

/** A copy of the person's index, to do with as one likes. With it Git knows which files have not changed. */
async function withIndex<T>(
  top: string,
  use: (env: Record<string, string>, place: string) => Promise<T>,
  how?: Asking,
): Promise<T> {
  const place = mkdtempSync(join(tmpdir(), "veynode-move-"));
  try {
    const index = join(place, "index");
    const own = await git(top, ["rev-parse", "--path-format=absolute", "--git-path", "index"], how);
    if (existsSync(own)) {
      copyFileSync(own, index);
      // By its time too: what was changed in the same second is only looked into when the index is not newer than that.
      const at = Math.floor(statSync(own).mtimeMs / 1000);
      utimesSync(index, at, at);
    }
    return await use({ ...how?.env, GIT_INDEX_FILE: index, ...NOBODY }, place);
  } finally {
    rmSync(place, { recursive: true, force: true });
  }
}

/**
 * Has a look at all that is in a folder. Neither the person's index nor a branch is touched. `from`: the commit whose
 * files Git is to know there, in place of those in that index.
 */
export async function withSnapshot<T>(
  top: string,
  use: (snapshot: Snapshot) => Promise<T>,
  { most = 4 * MOST_BYTES, from, ...how }: Asking & { most?: number; from?: string } = {},
): Promise<T> {
  if (await git(top, ["ls-files", "--unmerged"], how))
    throw new Error("There are conflicts in its files. Resolve them first.");
  const underway = await underwayIn(top, how);
  if (underway) throw new Error(`${underway} has begun in its folder. Finish it or abort it first.`);
  const others = await git(top, ["ls-files", "-z", "--modified", "--others", "--exclude-standard"], how);
  let bytes = 0;
  const leftOut: string[] = [];
  for (const path of new Set(others.split("\0").filter(Boolean))) {
    const isComing = path.split("/").some((part) => part.startsWith(COMING));
    if (isComing && Date.now() - (statOf(join(top, path))?.mtimeMs ?? 0) < COMING_MS)
      throw new Error("Files are still on their way into its folder. Wait until they are there.");
    // A repository of its own inside this one, such as a worktree.
    if (path.endsWith("/") || isComing) leftOut.push(path);
    else bytes += statOf(join(top, path))?.size ?? 0;
  }
  // Before Git has a copy of it. It packs text to about a quarter.
  if (bytes > most) throw new Error(TOO_LARGE);
  const take = async (env: Record<string, string>, place: string) => {
    if (from !== undefined) await git(top, ["read-tree", "-m", "-i", from], { ...how, env });
    await git(top, ["add", "--all", "--", ".", ...leftOut.map((path) => `:(exclude,literal)${path}`)], { ...how, env });
    const tree = await git(top, ["write-tree"], { ...how, env });
    const head = await git(top, ["rev-parse", "HEAD"], how);
    return await use({ head, tree, branch: await branchOf(top, how), env, place });
  };
  return await withIndex(top, take, how);
}

/**
 * What of a folder Git would leave behind without a word: repositories within it, as submodules are, and files that it
 * was told not to look at and that have changed.
 */
export async function hiddenIn(top: string): Promise<string[]> {
  const entries = (await git(top, ["ls-files", "-v", "-s", "-z"])).split("\0").filter(Boolean);
  const pathOf = (entry: string) => entry.slice(entry.indexOf("\t") + 1);
  const within = entries.filter((entry) => entry.startsWith("160000", 2)).map(pathOf);
  const others = await git(top, ["ls-files", "-z", "--others", "--exclude-standard"]);
  const own = others.split("\0").flatMap((path) => (path.endsWith("/") ? [path.slice(0, -1)] : []));
  // `S`: skip-worktree, in small letters: assume-unchanged. In a sparse checkout most of them are not there.
  const flagged = entries.filter((entry) => /^[Sa-z] (?!160000)/.test(entry)).map(pathOf);
  const there = flagged.filter((path) => statOf(join(top, path)) !== undefined);
  const changed =
    there.length === 0
      ? []
      : await withIndex(top, async (env) => {
          const input = there.join("\0");
          for (const flag of ["--no-skip-worktree", "--no-assume-unchanged"])
            await git(top, ["update-index", flag, "-z", "--stdin"], { env, input });
          const said = await git(top, ["ls-files", "-z", "--modified"], { env });
          const all = new Set(said.split("\0"));
          return there.filter((path) => all.has(path));
        });
  return [...within.filter((path) => existsSync(join(top, path, ".git"))), ...own, ...changed];
}

const POINTER = "version https://git-lfs";
/** Those of its files that are not here themselves, but only what Git LFS has in their place. */
export async function pointersIn(top: string): Promise<string[]> {
  const { code } = await ask(top, ["grep", "--quiet", "--untracked", "filter=lfs", "--", ":(glob)**/.gitattributes"]);
  if (code !== 0) return [];
  const paths = await git(top, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]);
  const said = (await git(top, ["check-attr", "-z", "--stdin", "filter"], { input: paths })).split("\0");
  const pointers = new Set<string>();
  for (let i = 0; i + 2 < said.length; i += 3)
    if (said[i + 2] === "lfs" && beginsWith(join(top, said[i]!), POINTER)) pointers.add(said[i]!);
  return [...pointers];
}

/** So many are named one by one. */
const MOST_NAMED = 20;
export function someOf(all: string[]): string[] {
  const more = all.length - MOST_NAMED;
  return more > 1 ? [...all.slice(0, MOST_NAMED), `${more} more like these`] : all;
}

/** Those of `pointersIn`, for the person. */
export const pointersLeft = async (top: string): Promise<string[]> =>
  someOf((await pointersIn(top)).map((path) => `${path} (which Git LFS keeps)`));

function beginsWith(path: string, text: string): boolean {
  if (statOf(path)?.isFile() !== true) return false;
  const file = openSync(path, "r");
  try {
    const bytes = Buffer.alloc(text.length);
    return bytes.toString("latin1", 0, readSync(file, bytes)) === text;
  } finally {
    closeSync(file);
  }
}

/** Two files whose names differ only in case are one on most Macs and on Windows: the second would replace the first. */
export async function mustFit(top: string, sent: string): Promise<void> {
  if ((await ask(top, ["config", "--type=bool", "core.ignorecase"])).out.trim() !== "true") return;
  const known = new Map<string, string>();
  for (const path of (await git(top, ["ls-tree", "-r", "-z", "--name-only", sent])).split("\0")) {
    const other = known.get(plain(path));
    if (other !== undefined) throw new Error(`${other} and ${path} would be the same file on that computer`);
    known.set(plain(path), path);
  }
}

export async function branchOf(top: string, how?: Asking): Promise<string> {
  const { code, out } = await ask(top, ["symbolic-ref", "--quiet", "--short", "HEAD"], how);
  return code === 0 ? out.trim() : "";
}

/** `most`: so many bytes that are not committed are looked into. */
export const stateOf = (top: string, how?: Asking & { most?: number }): Promise<FolderState> =>
  withSnapshot(top, async ({ head, tree, branch }) => ({ head, tree, branch }), how);

export const isSame = (one: FolderState, other: FolderState): boolean =>
  one.head === other.head && one.tree === other.tree && one.branch === other.branch;

/** Whether something is staged there that its file does not have any more. `FolderState` knows nothing of that. */
export async function hasStagedApart(top: string): Promise<boolean> {
  const only = ["--no-renames", "--untracked-files=no", "--ignore-submodules=dirty"];
  return /^\S\S /m.test(await git(top, ["status", "--porcelain", ...only]));
}

/** Whether a folder is still on the branch it was on then, and that has only got longer. */
export async function goesOnFrom(top: string, { head, branch }: Omit<FolderState, "tree">): Promise<boolean> {
  if ((await branchOf(top)) !== branch) return false;
  return (await ask(top, ["merge-base", "--is-ancestor", head, "HEAD"])).code === 0;
}

/**
 * Packs all that the other computer does not have: the commits, and in one more on top what is not committed, new files
 * too. `has`: commits that are there.
 */
export const pack = (top: string, has: string[]): Promise<{ bundle: Buffer; ref: string; state: FolderState }> =>
  withSnapshot(top, async ({ head, tree, branch, env, place }) => {
    const ref = `refs/veynode/${crypto.randomUUID()}`;
    try {
      const commit = await git(top, ["commit-tree", tree, "-p", head, "-m", "On its way to another computer"], { env });
      await git(top, ["update-ref", ref, commit]);
      const file = join(place, "bundle");
      await git(top, ["bundle", "create", "--quiet", file, ref, ...has.map((one) => `^${one}`)]);
      const bundle = readFileSync(file);
      if (bundle.length > MOST_BYTES) throw new Error(TOO_LARGE);
      return { bundle, ref, state: { head, tree, branch } };
    } finally {
      await ask(top, ["update-ref", "-d", ref]).catch(() => {});
    }
  });

/** Of a title, for a folder and a branch. Some programs trip over other letters in a path. */
export const slugOf = (title: string): string =>
  title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, LONGEST_NAME)
    .replace(/^-|-$/g, "") || "continued";

/** Whether nothing in it waits to be committed, new files too, and nothing of Git's goes on there. */
export const isClean = async (top: string): Promise<boolean> =>
  (await git(top, ["status", "--porcelain", "--untracked-files=normal"])) === "" && !(await underwayIn(top));

/**
 * Lays out what `pack` packed, on a new branch: what was not committed is not committed there either. `under`: the folder
 * where a new worktree comes. Without it that is the copy itself, which has to be clean. When it fails nothing is left of
 * it. `undo` takes it away again.
 */
export async function unpack(
  copy: string,
  { bundle, ref, title, under }: { bundle: Buffer; ref: string; title: string; under: string | undefined },
): Promise<{ folder: string; undo: () => Promise<void> }> {
  let undo = async () => {};
  try {
    const sent = await fetch(copy, bundle, ref);
    await mustFit(copy, sent);
    const { folder, branch } = await freeName(copy, slugOf(title), under);
    const top = under === undefined ? copy : folder;
    if (under === undefined) {
      if (!(await isClean(copy))) throw new Error("There are changes in this folder that are not committed");
      const was = await branchOf(copy);
      const before = was ? [was] : ["--detach", await git(copy, ["rev-parse", "HEAD"])];
      // What Git ignores here may be a file there.
      await git(copy, ["checkout", "--quiet", "--no-overwrite-ignore", "--no-track", "-b", branch, ref]);
      undo = async () => {
        // First as it was sent: then the new files go too, and only these.
        await git(copy, ["reset", "--quiet", "--hard", sent]);
        await git(copy, ["checkout", "--quiet", ...before]);
        await git(copy, ["branch", "-D", branch]);
      };
    } else {
      // Before it is there: Git leaves the branch behind when it fails with the files.
      undo = async () => {
        await ask(copy, ["worktree", "remove", "--force", folder]);
        await ask(copy, ["branch", "-D", branch]);
      };
      await git(copy, ["worktree", "add", "--quiet", "--no-track", "-b", branch, folder, ref]);
    }
    await git(top, ["reset", "--quiet", "--mixed", "HEAD~1"]);
    return { folder: plainPath(top), undo };
  } catch (error) {
    await undo().catch(() => {});
    throw error;
  } finally {
    await ask(copy, ["update-ref", "-d", ref]).catch(() => {});
  }
}

/**
 * Lays out what `pack` packed in a folder that has not changed since it was sent from there: on the branch it is on, with
 * what was not committed not committed here either. When it fails all is as before. `undo` makes it so again.
 */
export async function layBack(
  top: string,
  was: FolderState,
  { bundle, ref }: { bundle: Buffer; ref: string },
): Promise<{ undo: () => Promise<void> }> {
  try {
    const sent = await fetch(top, bundle, ref);
    await mustFit(top, sent);
    const head = await git(top, ["rev-parse", `${sent}~1`]);
    return await withSnapshot(top, async ({ env, ...now }) => {
      if (!isSame(now, was)) throw new Error("This folder has changed since the chat went on elsewhere");
      if (await hasStagedApart(top)) throw new Error("What is staged in this folder is in no file. Commit it first.");
      const lock = await git(top, ["rev-parse", "--path-format=absolute", "--git-path", "index.lock"]);
      if (existsSync(lock)) throw new Error(`Git is at work in this folder. If it is not, delete ${lock}`);
      const gone = await pathsIn(top, "D", was.tree, sent);
      const going = new Set(gone);
      for (const path of await pathsIn(top, "A", was.tree, sent))
        if (gone.some((one) => plain(one) === plain(path)) && statOf(join(top, path)))
          throw new Error(`${path} is there already, written another way`);
        else if (isInTheWay(top, path, going)) throw new Error(`${path} is there already, and Git ignores it`);
      // It takes only files that are as `was.tree` has them, and changes none when it cannot change all.
      await git(top, ["read-tree", "-m", "-u", was.tree, sent], { env });
      const undo = async () => {
        // The files first: for the rest Git may be locked. From `sent`, or those that came and Git ignores would stay.
        await withSnapshot(top, (one) => git(top, ["read-tree", "-m", "-u", one.tree, was.tree], one), { from: sent });
        await git(top, ["update-ref", "HEAD", was.head]);
        await git(top, ["reset", "--quiet", "--mixed"]);
      };
      try {
        // Not deleted there, but ignored since, such as an `.env`: then it did not come along.
        const { out } = await ask(top, ["check-ignore", "-z", "--stdin"], { input: gone.join("\0") });
        const kept = out.split("\0").filter(Boolean);
        if (kept.length > 0)
          await git(
            top,
            ["restore", `--source=${was.tree}`, "--worktree", "--pathspec-from-file=-", "--pathspec-file-nul"],
            {
              env: { GIT_LITERAL_PATHSPECS: "1" },
              input: kept.join("\0"),
            },
          );
        await git(top, ["update-ref", "-m", "veynode: back from another computer", "HEAD", head, was.head]);
        await git(top, ["reset", "--quiet", "--mixed"]);
      } catch (error) {
        await undo().catch(() => {});
        throw error;
      }
      return { undo };
    });
  } finally {
    await ask(top, ["update-ref", "-d", ref]).catch(() => {});
  }
}

/** Takes the commits of a bundle in, under the name they have in it. Gives the last one. */
async function fetch(top: string, bundle: Buffer, ref: string): Promise<string> {
  const place = mkdtempSync(join(tmpdir(), "veynode-move-"));
  try {
    const file = join(place, "bundle");
    writeFileSync(file, bundle, { mode: 0o600 });
    await git(top, ["fetch", "--quiet", "--no-tags", "--no-write-fetch-head", file, `${ref}:${ref}`]);
    return await git(top, ["rev-parse", ref]);
  } finally {
    rmSync(place, { recursive: true, force: true });
  }
}

/** The files that were added (`A`) or deleted (`D`) from one tree to another. */
async function pathsIn(top: string, what: "A" | "D", from: string, to: string): Promise<string[]> {
  const said = await git(top, [
    "diff-tree",
    "-r",
    "-z",
    "--no-renames",
    "--name-only",
    `--diff-filter=${what}`,
    from,
    to,
  ]);
  return said.split("\0").filter(Boolean);
}

/**
 * Whether something is where a new file comes, that is not among the files that go. Git would write over what it ignores
 * without a word.
 */
function isInTheWay(top: string, path: string, gone: Set<string>): boolean {
  // From the top, as a link on the way would lead somewhere else.
  for (let end = path.indexOf("/"); end !== -1; end = path.indexOf("/", end + 1)) {
    const at = path.slice(0, end);
    const there = statOf(join(top, at));
    if (!there?.isDirectory()) return there !== undefined && !gone.has(at);
  }
  const there = statOf(join(top, path));
  if (!there?.isDirectory()) return there !== undefined;
  const within = readdirSync(join(top, path), { recursive: true, withFileTypes: true });
  const files = within.filter((one) => !one.isDirectory()).map((one) => join(one.parentPath, one.name));
  return files.some((file) => !gone.has(relative(top, file).replaceAll(sep, "/")));
}

/** Also undefined below a file, where `lstatSync` throws in any case. */
function statOf(path: string): Stats | undefined {
  try {
    return lstatSync(path);
  } catch {
    return undefined;
  }
}

/** `deck-fix-login` for `deck`, on `fix-login`. With a number when one of the two is there already. */
export async function freeName(copy: string, name: string, under = ""): Promise<{ folder: string; branch: string }> {
  const main = (await repositoryOf(copy))?.main ?? copy;
  for (let i = 1; ; i++) {
    const branch = i === 1 ? name : `${name}-${i}`;
    const folder = join(under, `${basename(main)}-${branch}`);
    if (under && existsSync(folder)) continue;
    // Also one below it, as in a folder of that name.
    const taken = await git(copy, ["for-each-ref", "--count=1", "--ignore-case", `refs/heads/${branch}`]);
    if (!taken) return { folder, branch };
  }
}

/**
 * Where this computer has a repository of another one: the one at the same place in the home folder, or called `name`, or
 * used last. `used`: folders that somebody has worked in, the last one first.
 */
export async function findRepository(
  { roots, fromHome, name }: { roots: string[]; fromHome?: string | undefined; name: string },
  used: string[],
  homeFolder = homedir(),
): Promise<string | undefined> {
  const mains = new Set<string>();
  for await (const top of copiesOf({ roots, fromHome }, used, { homeFolder, ms: GIT_MS })) {
    const one = await repositoryOf(top).catch(() => undefined);
    if (one) mains.add(one.main);
  }
  const all = [...mains];
  const same = fromHome === undefined ? undefined : join(realpathSync(homeFolder), fromHome);
  return all.find((main) => main === same) ?? all.find((main) => basename(main) === name) ?? all[0];
}
