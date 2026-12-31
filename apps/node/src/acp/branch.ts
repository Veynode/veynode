/**
 * The Git branch a chat worked on, for the lists. It may be that of a worktree, not of the chat's folder.
 * `HEAD` is read as a file: no program starts at the end of each turn, and a Mac without the developer tools asks for
 * nothing.
 */

import { readFileSync, realpathSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

import { repositoryOf } from "../bench/files";
import { plainPath } from "../programs";
import type { Log } from "./log";
import { placesIn } from "./named-files";
import { callIn } from "./outline";

/** A chat that worked on a branch. `repository`: the same for all its worktrees. */
export type BranchChat = {
  id: string;
  folder: string;
  repository: string;
  branch: string;
  createdAt: number;
  updatedAt: number;
  endedAt?: number | undefined;
};

/** Where Git keeps what is of this one worktree. */
function gitDirOf(top: string): string | undefined {
  const dot = join(top, ".git");
  if (statSync(dot).isDirectory()) return dot;
  const said = /^gitdir: (.+)$/m.exec(readFileSync(dot, "utf8"))?.[1];
  return said === undefined ? undefined : resolve(top, said.trim());
}

/** What all worktrees of a repository share: it says whether two folders are of the same one. */
export function familyOf(top: string): string | undefined {
  try {
    const own = gitDirOf(top);
    if (own === undefined) return undefined;
    let common = own;
    try {
      common = resolve(own, readFileSync(join(own, "commondir"), "utf8").trim());
    } catch {
      // The main folder has none.
    }
    return realpathSync(common);
  } catch {
    return undefined;
  }
}

/** The branch a repository's folder is on. Empty: on none. Undefined: it cannot say. */
function headOf(top: string): string | undefined {
  try {
    const dir = gitDirOf(top);
    if (dir === undefined) return undefined;
    const name = /^ref: refs\/heads\/(.+)$/m.exec(readFileSync(join(dir, "HEAD"), "utf8"))?.[1]?.trim();
    // A repository that keeps its refs in another way says `.invalid` here.
    return name === undefined || name === ".invalid" ? "" : name;
  } catch {
    return undefined;
  }
}

/**
 * The repository folder that the calls since `from` worked in: of those, one where files were changed before one that was
 * only read. With a chat's folder in a repository, only that one and its worktrees count: what is read elsewhere says
 * nothing.
 */
function workedIn(log: Log, from: number, cwd: string, home: string | undefined): string | undefined {
  const changed: string[] = [];
  for (const event of log.only(["update", "permission"], from)) {
    const call = callIn(event);
    if (call?.kind !== "edit" && call?.kind !== "delete" && call?.kind !== "move") continue;
    for (const { path } of call.locations ?? []) changed.unshift(resolve(cwd, plainPath(path)));
  }
  for (const place of [...changed, ...placesIn(log, cwd, from)]) {
    const top = repositoryOf(place);
    if (top !== undefined && (home === undefined || familyOf(top) === home)) return top;
  }
  return undefined;
}

/**
 * The branch after the turn that began at `from`, and the folder it is read in. `before`: that folder as it was, which
 * stays when the turn worked nowhere, as one that only ran `git checkout`. A branch that cannot be read is left out: what
 * was said before stays.
 */
export function branchAfter(
  log: Log,
  from: number,
  { cwd, noFolder, before }: { cwd: string; noFolder: boolean; before: string | undefined },
): { worksIn?: string; branch?: string } {
  // A folder that nobody chose may lie in a repository, such as one of the home folder.
  const own = noFolder ? undefined : repositoryOf(cwd);
  const home = own === undefined ? undefined : familyOf(own);
  const top = workedIn(log, from, cwd, home) ?? before ?? own;
  if (top === undefined) return {};
  const branch = headOf(top);
  return branch === undefined ? { worksIn: top } : { worksIn: top, branch };
}
