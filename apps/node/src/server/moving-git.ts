import { copyFileSync, existsSync, lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, join } from "node:path";

import { answerOf, find, plainPath, withSearchPath } from "../programs";

/** What goes along with a chat of its files, packed. More is for a remote that both computers know. */
export const MOST_BYTES = 40 * 1024 * 1024;
/** The other computer is asked which of so many of the last commits it has. */
const COMMITS = 200;
const GIT_MS = 120_000;
const LONGEST_NAME = 40;

const TOO_LARGE = "Too much has changed to send it along. Commit and push it first, and pull it on the other computer.";

/** What is committed by us is only on its way: nobody keeps it. */
const NOBODY = Object.fromEntries(
  ["AUTHOR", "COMMITTER"].flatMap((who) => [
    [`GIT_${who}_NAME`, "Veynode"],
    [`GIT_${who}_EMAIL`, "veynode@localhost"],
  ]),
);

type Asked = { env?: Record<string, string>; input?: string };

async function ask(folder: string, args: string[], { env, input }: Asked = {}) {
  const git = find("git");
  if (!git) throw new Error("Git is not installed on this computer");
  const said = await answerOf(
    [git, "-c", "core.quotePath=false", ...args],
    { ...withSearchPath(process.env), GIT_TERMINAL_PROMPT: "0", LC_ALL: "C", ...env },
    GIT_MS,
    { cwd: folder, ...(input !== undefined && { input }) },
  );
  if (!said) throw new Error("Git did not answer");
  return said;
}

/** What it prints, without the newline at the end. Throws what it says when it fails. */
async function git(folder: string, args: string[], asked?: Asked): Promise<string> {
  const { code, out, text } = await ask(folder, args, asked);
  if (code !== 0) throw new Error(`Git: ${/^(?:error|fatal): (.+)$/m.exec(text)?.[1] ?? `${args[0]} failed`}`);
  return out.replace(/\r?\n$/, "");
}

const linesOf = (text: string) => text.split("\n").filter(Boolean);

/** The repository a folder is in. */
export type Repository = {
  /** Where its files are, and where those of its first worktree are. */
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
  const roots = await ask(folder, ["rev-list", "--max-parents=0", "HEAD"]);
  if (!top || roots.code !== 0) return undefined;
  const all = await git(folder, ["worktree", "list", "--porcelain"]);
  const main = /^worktree (.*)$/m.exec(all)?.[1] ?? top;
  return { top, main, within, roots: linesOf(roots.out) };
}

/** The last commits, for the other computer to say which it has. */
export const commitsOf = async (top: string): Promise<string[]> =>
  linesOf(await git(top, ["rev-list", `--max-count=${COMMITS}`, "HEAD"]));

/** Which of these commits are here. */
export async function known(top: string, commits: string[]): Promise<string[]> {
  const said = await git(top, ["cat-file", "--batch-check"], { input: `${commits.join("\n")}\n` });
  return linesOf(said).flatMap((line) => (line.split(" ")[1] === "commit" ? [line.split(" ")[0]!] : []));
}

/**
 * Packs all that the other computer does not have: the commits, and in one more on top what is not committed, new files
 * too. Neither the person's index nor a branch is touched. `has`: commits that are there.
 */
export async function pack(top: string, has: string[]): Promise<{ bundle: Buffer; ref: string }> {
  if (await git(top, ["ls-files", "--unmerged"]))
    throw new Error("There are conflicts in its files. Resolve them first.");
  const others = await git(top, ["ls-files", "-z", "--modified", "--others", "--exclude-standard"]);
  let bytes = 0;
  const repositories: string[] = [];
  for (const path of new Set(others.split("\0").filter(Boolean))) {
    // One of its own inside this one, such as a worktree.
    if (path.endsWith("/")) repositories.push(path);
    else bytes += lstatSync(join(top, path), { throwIfNoEntry: false })?.size ?? 0;
  }
  // Before Git has a copy of it. It packs text to about a quarter.
  if (bytes > 4 * MOST_BYTES) throw new Error(TOO_LARGE);
  const place = mkdtempSync(join(tmpdir(), "veynode-move-"));
  const ref = `refs/veynode/${crypto.randomUUID()}`;
  try {
    const index = join(place, "index");
    const own = await git(top, ["rev-parse", "--path-format=absolute", "--git-path", "index"]);
    // With it Git knows which files have not changed.
    if (existsSync(own)) copyFileSync(own, index);
    const env = { GIT_INDEX_FILE: index, ...NOBODY };
    await git(top, ["add", "--all", "--", ".", ...repositories.map((path) => `:(exclude,literal)${path}`)], { env });
    const tree = await git(top, ["write-tree"], { env });
    const commit = await git(top, ["commit-tree", tree, "-p", "HEAD", "-m", "On its way to another computer"], { env });
    await git(top, ["update-ref", ref, commit]);
    const file = join(place, "bundle");
    await git(top, ["bundle", "create", "--quiet", file, ref, ...has.map((one) => `^${one}`)]);
    const bundle = readFileSync(file);
    if (bundle.length > MOST_BYTES) throw new Error(TOO_LARGE);
    return { bundle, ref };
  } finally {
    await ask(top, ["update-ref", "-d", ref]).catch(() => {});
    rmSync(place, { recursive: true, force: true });
  }
}

/** Of a title, for a folder and a branch. Some programs trip over other letters in a path. */
export const slugOf = (title: string): string =>
  title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, LONGEST_NAME)
    .replace(/^-|-$/g, "") || "continued";

/** Whether nothing in it waits to be committed, new files too. */
export const isClean = async (top: string): Promise<boolean> =>
  (await git(top, ["status", "--porcelain", "--untracked-files=normal"])) === "";

/**
 * Lays out what `pack` packed, on a new branch: what was not committed is not committed there either. `under`: the folder
 * where a new worktree comes. Without it that is the copy itself, which has to be clean. When it fails nothing is left of
 * it. `undo` takes it away again.
 */
export async function unpack(
  copy: string,
  { bundle, ref, title, under }: { bundle: Buffer; ref: string; title: string; under: string | undefined },
): Promise<{ folder: string; undo: () => Promise<void> }> {
  const place = mkdtempSync(join(tmpdir(), "veynode-move-"));
  let undo = async () => {};
  try {
    const file = join(place, "bundle");
    writeFileSync(file, bundle, { mode: 0o600 });
    await git(copy, ["fetch", "--quiet", "--no-tags", "--no-write-fetch-head", file, `${ref}:${ref}`]);
    const sent = await git(copy, ["rev-parse", ref]);
    const { folder, branch } = await freeName(copy, slugOf(title), under);
    const top = under === undefined ? copy : folder;
    if (under === undefined) {
      if (!(await isClean(copy))) throw new Error("There are changes in this folder that are not committed");
      const { code, out } = await ask(copy, ["symbolic-ref", "--quiet", "--short", "HEAD"]);
      const before = code === 0 ? [out.trim()] : ["--detach", await git(copy, ["rev-parse", "HEAD"])];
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
    rmSync(place, { recursive: true, force: true });
  }
}

/** `deck-fix-login` for `deck`, on `fix-login`. With a number when one of the two is there already. */
export async function freeName(copy: string, name: string, under = ""): Promise<{ folder: string; branch: string }> {
  const main = (await repositoryOf(copy))?.main ?? copy;
  for (let i = 1; ; i++) {
    const branch = i === 1 ? name : `${name}-${i}`;
    const folder = join(under, `${basename(main)}-${branch}`);
    if (under && existsSync(folder)) continue;
    const { code } = await ask(copy, ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`]);
    if (code !== 0) return { folder, branch };
  }
}

/** The repository with one of these first commits among those that some folders are in. The one called `name` comes first. */
export async function findRepository(folders: string[], roots: string[], name: string): Promise<string | undefined> {
  const found = new Set<string>();
  for (const folder of new Set(folders)) {
    const one = await repositoryOf(folder).catch(() => undefined);
    if (one?.roots.some((root) => roots.includes(root))) found.add(one.main);
  }
  const all = [...found];
  return all.find((main) => basename(main) === name) ?? all[0];
}

/** Where a folder of another computer would be here: at the same place in the home folder. */
export const sameInHome = (fromHome: string | undefined): string[] =>
  fromHome === undefined ? [] : [join(homedir(), fromHome)];
