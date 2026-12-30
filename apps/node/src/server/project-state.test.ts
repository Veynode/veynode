import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { stateOf } from "./moving-git";
import { compareProject, projectState } from "./project-state";

let home: string;
let here: string;
let there: string;

const ME = ["-c", "user.name=Ann", "-c", "user.email=ann@example.com", "-c", "commit.gpgsign=false"];
const git = (folder: string, ...args: string[]) => {
  const { exitCode, stdout, stderr } = Bun.spawnSync(["git", ...ME, ...args], { cwd: folder });
  if (exitCode !== 0) throw new Error(stderr.toString());
  return stdout.toString().trimEnd();
};
const write = (folder: string, name: string, text: string) => writeFileSync(join(folder, name), text);
const commit = (folder: string, name: string) => {
  write(folder, name, name);
  git(folder, "add", ".");
  git(folder, "commit", "-qm", name);
};
const stateIn = async (folder: string, chats: Parameters<typeof projectState>[1] = []) =>
  (await projectState(folder, chats))!;
const compared = async (
  folder: string,
  other: Awaited<ReturnType<typeof stateIn>>,
  chats: Parameters<typeof projectState>[1] = [],
) => (await compareProject({ path: folder, head: (await stateIn(folder)).head, others: [other] }, chats))[0];

beforeEach(() => {
  // With the sign that stands between two folders for Git, and one that is quoted.
  home = realpathSync(mkdtempSync(join(tmpdir(), "veynode-state-ä:")));
  [here, there] = [join(home, "a", "shop"), join(home, "b", "shop")];
  mkdirSync(join(here, "src"), { recursive: true });
  git(here, "init", "-q", "-b", "main");
  write(here, ".gitignore", ".env\n");
  commit(here, "one");
  git(home, "clone", "-q", here, there);
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

test("counts what is not committed, and has the tree that a move would send", async () => {
  expect(await stateIn(here)).toMatchObject({
    changes: 0,
    branch: "main",
    tree: git(here, "rev-parse", "HEAD^{tree}"),
  });
  write(here, "one", "changed");
  write(here, "src/two", "new");
  write(here, "src/three", "new");
  write(here, ".env", "secret");
  // A repository of its own does not go along.
  git(here, "init", "-q", "own");
  const now = await stateIn(join(here, "src"));
  expect(now.changes).toBe(3);
  expect(now.changedAt).toBe(Math.round(statSync(join(here, "src/three")).mtimeMs));
  expect(now.tree).toBe((await stateOf(here)).tree);
});

test("leaves no trace in the repository, also while somebody has its lock", async () => {
  write(here, "one", "changed");
  write(here, "new", "new");
  write(here, ".git/index.lock", "");
  // Git may say of an object that it has it still, by its time. What is in the files stays.
  const all = () =>
    readdirSync(join(here, ".git"), { recursive: true, encoding: "utf8" })
      .toSorted()
      .map((name) => {
        const at = join(here, ".git", name);
        return `${name} ${statSync(at).isFile() ? Bun.hash(readFileSync(at)) : ""}`;
      });
  const before = all();
  const now = await stateIn(here);
  expect(now.tree).toBeDefined();
  await compared(here, await stateIn(there));
  expect(all()).toEqual(before);
});

test("says how many commits each has that the other has not, also when it does not know the other's", async () => {
  commit(there, "two");
  commit(there, "three");
  expect(await compared(there, await stateIn(here))).toMatchObject({ ahead: 2, behind: 0 });
  expect(await compared(here, await stateIn(there))).toEqual({ ahead: 0, had: undefined });
  commit(here, "four");
  expect(await compared(here, await stateIn(there))).toEqual({ ahead: 1, had: undefined });
  expect(await compared(there, await stateIn(here))).toEqual({ ahead: 2, had: undefined });
});

test("knows a last commit that is here on another branch, and works on no branch and in a worktree", async () => {
  git(there, "checkout", "-q", "--detach");
  expect(await stateIn(there)).toMatchObject({ branch: "" });
  commit(here, "two");
  git(here, "worktree", "add", "-q", "-b", "old", join(home, "a", "old"), "HEAD~1");
  const tree = join(home, "a", "old");
  expect(await stateIn(tree)).toMatchObject({ branch: "old", changes: 0 });
  expect(await compared(tree, await stateIn(here))).toMatchObject({ ahead: 0, behind: 1, onBranch: true });
  expect(await compared(here, await stateIn(tree))).toEqual({ ahead: 1, behind: 0, had: undefined });
});

test("has no tree in the middle of a merge", async () => {
  commit(there, "two");
  write(here, "two", "another");
  git(here, "add", ".");
  git(here, "commit", "-qm", "Two");
  Bun.spawnSync(["git", ...ME, "pull", "-q", "--no-rebase", there, "main"], { cwd: here });
  expect(await stateIn(here)).toMatchObject({ changes: 1, tree: undefined });
});

test("names the chat that worked in the folder last, and knows what one has brought or taken along", async () => {
  write(there, "one", "changed");
  const left = await stateIn(there);
  const twin = { move: "m", seq: 1, branch: "main", head: left.head, tree: left.tree! };
  const chat = (id: string, cwd: string, more = {}) => ({ id, cwd, twins: {}, isOver: false, ...more });
  const elsewhere = chat("a", home);
  const over = chat("b", here, { isOver: true, twins: { x: twin } });
  const chats = [elsewhere, over, chat("c", join(here, "src")), chat("d", here)];
  expect((await stateIn(here, chats)).chat).toBe("c");
  expect((await compared(here, left, chats))?.had).toBe("folder");
  expect((await compared(here, left, [chat("a", home, { twins: { x: twin } })]))?.had).toBe("computer");
  write(there, "one", "changed again");
  expect((await compared(here, await stateIn(there), chats))?.had).toBeUndefined();
});

test("no state: a folder without Git, or one that is gone", async () => {
  expect(await projectState(home, [])).toBeNull();
  expect(await projectState(join(home, "never"), [])).toBeNull();
});
