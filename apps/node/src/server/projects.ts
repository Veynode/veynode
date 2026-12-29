import type { Params } from "@veynode/protocol";
import { realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join, relative, sep } from "node:path";

import { GUARDED, repositoryOf } from "../bench/files";
import { answerOf, find, plainPath, withSearchPath } from "../programs";

/** A Git repository as another computer can know it again, and where in it a folder is. */
export type Project = Params<"folder/same">;

/** Somebody waits for the answer. */
const GIT_MS = 5000;
/** So many repositories are asked at the same time. */
const AT_ONCE = 8;

/** What Git prints. Undefined where it cannot say. */
async function git(top: string, args: string[], input?: string): Promise<string | undefined> {
  const program = find("git");
  if (!program) return undefined;
  const env = {
    ...withSearchPath(process.env),
    // Set while Git runs one of its hooks. They would turn it to that repository.
    ...{ GIT_DIR: undefined, GIT_WORK_TREE: undefined, GIT_INDEX_FILE: undefined },
    // A copy without all of its history would look on its server for a commit that it does not have.
    ...{ GIT_NO_LAZY_FETCH: "1", GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" },
  };
  const said = await answerOf([program, "--no-optional-locks", ...args], env, GIT_MS, {
    cwd: top,
    ...(input !== undefined && { input }),
  });
  return said?.code === 0 ? said.out : undefined;
}

const linesOf = (text = "") => text.split("\n").filter(Boolean);
const real = (path: string) => realpath(path).catch(() => undefined);
const isFolder = async (path: string) => (await stat(path).catch(() => undefined))?.isDirectory() === true;

/** The commits without a parent: a repository has the same ones on every computer. */
const rootsOf = async (top: string) => linesOf(await git(top, ["rev-list", "--max-parents=0", "HEAD"]));

/**
 * The top of the repository that a folder, as it is really called, is in. Not when that is the home folder: who keeps
 * their settings in Git has not all of their folders in one project.
 */
function topOf(folder: string, home: string | undefined): string | undefined {
  const top = repositoryOf(folder);
  return top === home ? undefined : top;
}

/** The repository a folder is in. Null: in none, or in one without a commit, or the folder is gone. */
export async function projectOf(folder: string, homeFolder = homedir()): Promise<Project | null> {
  const [at, home] = await Promise.all([folder, homeFolder].map(real));
  const top = at && topOf(at, home);
  if (!top) return null;
  const roots = await rootsOf(top);
  if (roots.length === 0) return null;
  const isInHome = home !== undefined && top.startsWith(home + sep);
  return {
    ...{ roots, within: plainPath(relative(top, at)) },
    ...(isInHome && { fromHome: plainPath(relative(home, top)) }),
  };
}

/** Its history is only gone through where the commit is there at all, so many other repositories take no time. */
async function isOf(top: string, { roots }: Project): Promise<boolean> {
  const said = linesOf(await git(top, ["cat-file", "--batch-check"], `${roots.join("\n")}\n`));
  if (!said.some((line) => line.split(" ")[1] === "commit")) return false;
  return (await rootsOf(top)).some((root) => roots.includes(root));
}

/**
 * The folder here of a project from another computer. `used`: folders that somebody has worked in, the last one first:
 * of several copies or worktrees it is the one used last. One that was never used is looked for where the other computer
 * has it. In it the same folder as there, or its top where that is missing. Null: it is not known here.
 */
export async function sameProject(project: Project, used: string[], homeFolder = homedir()): Promise<string | null> {
  const home = await real(homeFolder);
  const { within, fromHome } = project;
  /** Each as it is really called, and as the person's chats call it. */
  const names = new Map<string, string>();
  const tops = new Set<string>();
  for (const folder of new Set(used)) {
    const at = await real(folder);
    if (at === undefined) continue;
    if (!names.has(at)) names.set(at, folder);
    const top = topOf(at, home);
    if (top !== undefined) tops.add(top);
  }
  // macOS would ask the person, who may sit at the other computer.
  if (fromHome !== undefined && !(process.platform === "darwin" && GUARDED.includes(fromHome.split("/")[0]!))) {
    const at = await real(join(homeFolder, fromHome));
    if (at !== undefined && topOf(at, home) === at) tops.add(at);
  }
  const all = [...tops];
  for (let i = 0; i < all.length; i += AT_ONCE) {
    const some = all.slice(i, i + AT_ONCE);
    const are = await Promise.all(some.map((top) => isOf(top, project)));
    const top = some.find((_, j) => are[j]);
    if (top === undefined) continue;
    const same = join(top, within);
    const found = (await isFolder(same)) ? same : top;
    return plainPath(names.get(found) ?? found);
  }
  return null;
}
