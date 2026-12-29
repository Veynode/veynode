import type { Params, ProjectCompared, ProjectState } from "@veynode/protocol";
import { lstat, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { COMING } from "../bench/disk";
import { repositoryOf } from "../bench/files";
import type { Twin } from "../store/session-store";
import { type Asking, ask, branchOf, commitsOf, git, known, stateOf } from "./moving-git";
import { real } from "./projects";

/** Somebody waits for each answer of Git's, and it is only to be told what there is. */
const GIT_MS = 5000;
/** Of what is not committed. More is not read only to compare it. */
const MOST_BYTES = 40 * 1024 * 1024;
/** So many changed files are asked when they were written. */
const MOST_TIMES = 1000;

type Chat = { id: string; cwd: string; twins: Readonly<Record<string, Twin>>; isOver: boolean };

/**
 * Asks Git without a trace: what it has to write goes to a folder of its own, that is gone afterwards. It takes no lock,
 * so an agent can work there meanwhile, starts no watcher, and gets nothing from a server.
 */
async function onlyLooking<T>(top: string, look: (how: Asking) => Promise<T>): Promise<T> {
  const place = await mkdtemp(join(tmpdir(), "veynode-look-"));
  try {
    const own = await git(top, ["rev-parse", "--path-format=absolute", "--git-path", "objects"], { ms: GIT_MS });
    const objects = join(place, "objects");
    await mkdir(objects);
    const settings = { "core.fsmonitor": "false", "lfs.storage": join(place, "lfs") };
    const env = {
      ...{ GIT_OPTIONAL_LOCKS: "0", GIT_NO_LAZY_FETCH: "1" },
      // In quotes a path may have the sign that stands between two.
      ...{ GIT_OBJECT_DIRECTORY: objects, GIT_ALTERNATE_OBJECT_DIRECTORIES: JSON.stringify(own) },
      GIT_CONFIG_COUNT: String(Object.keys(settings).length),
      ...Object.fromEntries(
        Object.entries(settings).flatMap(([key, value], i) => [
          [`GIT_CONFIG_KEY_${i}`, key],
          [`GIT_CONFIG_VALUE_${i}`, value],
        ]),
      ),
    };
    return await look({ env, ms: GIT_MS });
  } finally {
    await rm(place, { recursive: true, force: true });
  }
}

const topOf = async (folder: string): Promise<string | undefined> => {
  const at = await real(folder);
  return at && repositoryOf(at);
};

/** Their paths, new files too, but for a repository within this one and what is still being copied in. */
export async function changedIn(top: string, how: Asking): Promise<string[]> {
  const all = ["--untracked-files=all", "--no-renames", "--ignore-submodules=dirty"];
  const said = await git(top, ["status", "--porcelain", "-z", ...all], how);
  const paths = said.split("\0").flatMap((line) => (line ? [line.slice(3)] : []));
  return paths.filter((path) => !path.endsWith("/") && !path.split("/").some((part) => part.startsWith(COMING)));
}

/** `chats`: those on this computer, the one that was used last first. */
export async function projectState(folder: string, chats: Chat[]): Promise<ProjectState | null> {
  const top = await topOf(folder);
  if (top === undefined) return null;
  return await onlyLooking(top, async (how) => {
    const [last, commits, branch, changed] = await Promise.all([
      git(top, ["rev-list", "--max-count=1", "--timestamp", "HEAD"], how),
      commitsOf(top, how),
      branchOf(top, how),
      changedIn(top, how),
    ]);
    const [seconds, head = ""] = last.split(" ");
    const tree =
      changed.length === 0
        ? await git(top, ["rev-parse", `${head}^{tree}`], how)
        : await stateOf(top, { ...how, most: MOST_BYTES }).then(
            // Committed meanwhile: what was counted is no longer so.
            (state) => (state.head === head ? state.tree : undefined),
            () => undefined,
          );
    const times = await Promise.all(
      changed.slice(0, MOST_TIMES).map(async (path) => (await lstat(join(top, path)).catch(() => undefined))?.mtimeMs),
    );
    const written = Math.max(0, ...times.map((at) => at ?? 0));
    let chat: string | undefined;
    for (const { id, cwd, isOver } of chats)
      if (!isOver && (await topOf(cwd)) === top) {
        chat = id;
        break;
      }
    return {
      ...{ head, commits, branch, tree, chat },
      committedAt: Number(seconds) * 1000,
      changes: changed.length,
      ...(written > 0 && { changedAt: Math.round(written) }),
    };
  });
}

type Other = Params<"folder/compare">["others"][number];

export async function compareProject(
  { path, head, others }: Params<"folder/compare">,
  chats: Chat[],
): Promise<ProjectCompared[]> {
  const top = await topOf(path);
  if (top === undefined) return others.map(() => ({}));
  return await onlyLooking(top, (how) =>
    Promise.all(
      others.map(async (other) => ({
        ...(await commitsTo(top, head, other, how).catch(() => ({}))),
        had: await hadIn(top, other, chats),
      })),
    ),
  );
}

async function commitsTo(top: string, head: string, other: Other, how: Asking): Promise<ProjectCompared> {
  const count = async (...what: string[]) => Number(await git(top, ["rev-list", "--count", ...what], how));
  const here = await known(top, other.commits, how);
  // From the last ones that both have on: all before these are in both.
  if (!here.includes(other.head))
    return here.length > 0 ? { ahead: await count(head, ...here.map((one) => `^${one}`)) } : {};
  const [ahead, behind] = await Promise.all([count(head, `^${other.head}`), count(other.head, `^${head}`)]);
  if (behind === 0) return { ahead, behind };
  const isOn = await ask(top, ["for-each-ref", "--count=1", `--contains=${other.head}`, "refs/heads"], how);
  return { ahead, behind, ...(isOn.code === 0 && isOn.out !== "" && { onBranch: true as const }) };
}

/** Where a chat was here when the folder there was as it is now: then nothing in that is new. */
async function hadIn(top: string, { head, tree }: Other, chats: Chat[]): Promise<ProjectCompared["had"]> {
  if (tree === undefined) return undefined;
  const had = chats.filter(({ twins }) => Object.values(twins).some((one) => one.head === head && one.tree === tree));
  for (const { cwd } of had) if ((await topOf(cwd)) === top) return "folder";
  return had.length > 0 ? "computer" : undefined;
}
