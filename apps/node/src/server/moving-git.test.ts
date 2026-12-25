import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  commitsOf,
  findRepository,
  goesOnFrom,
  known,
  layBack,
  pack,
  repositoryOf,
  slugOf,
  stateOf,
  unpack,
} from "./moving-git";

let home: string;
/** The repository of one computer, and its clone on another. */
let here: string;
let there: string;

const ME = ["-c", "user.name=Ann", "-c", "user.email=ann@example.com", "-c", "commit.gpgsign=false"];
const git = (folder: string, ...args: string[]) => {
  const { exitCode, stdout, stderr } = Bun.spawnSync(["git", ...ME, ...args], { cwd: folder });
  if (exitCode !== 0) throw new Error(stderr.toString());
  return stdout.toString().trimEnd();
};
const write = (folder: string, name: string, text: string) => writeFileSync(join(folder, name), text);
const read = (folder: string, name: string) => readFileSync(join(folder, name), "utf8");

beforeEach(() => {
  home = realpathSync(mkdtempSync(join(tmpdir(), "veynode-moving-")));
  here = join(home, "a", "deck");
  there = join(home, "b", "deck");
  mkdirSync(join(here, "src"), { recursive: true });
  git(here, "init", "-q", "-b", "main");
  for (const name of ["kept", "changed", "gone", "src/one"]) write(here, name, `${name}\n`);
  write(here, ".gitignore", ".env\n");
  git(here, "add", ".");
  git(here, "commit", "-qm", "First");
  git(home, "clone", "-q", here, there);
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

async function send(title: string, under: string | undefined = join(home, "b")) {
  const packed = await pack(here, await known(there, await commitsOf(here)));
  return await unpack(there, { ...packed, title, under });
}

test("commits and what is not committed arrive as they were, and neither repository is changed", async () => {
  write(here, "pushed", "not yet\n");
  git(here, "add", "pushed");
  git(here, "commit", "-qm", "Second");
  write(here, "changed", "staged\n");
  git(here, "add", "changed");
  write(here, "changed", "changed since\n");
  write(here, "new äö", "new\n");
  write(here, ".env", "secret\n");
  rmSync(join(here, "gone"));
  write(there, "kept", "being changed there\n");
  const before = git(here, "status", "--porcelain");

  const { folder } = await send("Fix the login!");
  expect(folder).toBe(join(home, "b", "deck-fix-the-login"));
  expect(git(folder, "log", "--format=%s")).toBe("Second\nFirst");
  expect(git(folder, "branch", "--show-current")).toBe("fix-the-login");
  expect(read(folder, "changed")).toBe("changed since\n");
  expect(read(folder, "new äö")).toBe("new\n");
  expect(existsSync(join(folder, "gone"))).toBe(false);
  expect(existsSync(join(folder, ".env"))).toBe(false);
  expect(git(folder, "-c", "core.quotePath=false", "status", "--porcelain").split("\n")).toEqual([
    " M changed",
    " D gone",
    '?? "new äö"',
  ]);

  expect(git(here, "status", "--porcelain")).toBe(before);
  expect(git(there, "status", "--porcelain")).toBe(" M kept");
  for (const one of [here, there]) expect(git(one, "for-each-ref", "refs/veynode")).toBe("");
});

test("with nothing to send there is still a folder, and a second one of that name gets a number", async () => {
  const first = await send("Same");
  const second = await send("Same");
  expect([first, second].map(({ folder }) => folder.split("/").at(-1))).toEqual(["deck-same", "deck-same-2"]);
  await second.undo();
  expect(existsSync(second.folder)).toBe(false);
  expect(git(there, "branch", "--format=%(refname:short)").split("\n")).toEqual(["main", "same"]);
});

test("in the copy itself it comes on a new branch, unless something there would be lost", async () => {
  write(here, "new", "new\n");
  write(here, "changed", "changed since\n");
  const packed = await pack(here, await known(there, await commitsOf(here)));
  const into = () => unpack(there, { ...packed, title: "In place", under: undefined });
  write(there, "mine", "mine\n");
  await expect(into()).rejects.toThrow("not committed");
  rmSync(join(there, "mine"));
  // Nor is a file overwritten that Git ignores there.
  write(join(there, ".git", "info"), "exclude", "new\n");
  write(there, "new", "mine\n");
  await expect(into()).rejects.toThrow("overwritten");
  expect(read(there, "new")).toBe("mine\n");
  rmSync(join(there, "new"));
  write(join(there, ".git", "info"), "exclude", "");

  const { folder, undo } = await into();
  expect(folder).toBe(there);
  expect(git(there, "status", "--porcelain", "--branch")).toBe("## in-place\n M changed\n?? new");
  await undo();
  expect(git(there, "status", "--porcelain", "--branch")).toBe("## main...origin/main");
  expect(git(there, "branch", "--format=%(refname:short)")).toBe("main");
});

describe("back in the folder it came from", () => {
  /** The folder on the other computer, and how both were when it got there. */
  let folder: string;
  let was: Awaited<ReturnType<typeof stateOf>>;
  const back = async () => layBack(here, was, await pack(folder, await known(here, await commitsOf(folder))));

  beforeEach(async () => {
    write(here, "changed", "changed\n");
    write(here, "new", "new\n");
    write(here, "secret", "secret\n");
    ({ folder } = await send("Fix"));
    was = await stateOf(here);
    const { head, tree } = await stateOf(folder);
    expect({ head, tree }).toEqual({ head: was.head, tree: was.tree });
  });

  test("all that was done since is there on the same branch, and what was not committed is not", async () => {
    write(folder, "changed", "committed\n");
    git(folder, "commit", "-qam", "Second");
    write(folder, "kept", "changed there\n");
    rmSync(join(folder, "new"));
    mkdirSync(join(folder, "new"));
    write(folder, "new/file", "new\n");
    // It is still there, but does not come along any more.
    write(folder, ".gitignore", ".env\nsecret\n");
    expect(await goesOnFrom(folder, { ...was, branch: "fix" })).toBe(true);

    const { undo } = await back();
    expect(git(here, "log", "--format=%s")).toBe("Second\nFirst");
    expect(git(here, "status", "--porcelain", "--branch").split("\n")).toEqual([
      "## main",
      " M .gitignore",
      " M kept",
      "?? new/",
    ]);
    expect(read(here, "changed")).toBe("committed\n");
    expect(read(here, "new/file")).toBe("new\n");
    expect(read(here, "secret")).toBe("secret\n");
    expect((await stateOf(here)).tree).toBe((await stateOf(folder)).tree);
    expect(git(here, "for-each-ref", "refs/veynode")).toBe("");

    await undo();
    expect(await stateOf(here)).toEqual(was);
    expect(read(here, "secret")).toBe("secret\n");
  });

  test("nothing is lost of what the person did here meanwhile", async () => {
    write(folder, ".env", "theirs\n");
    git(folder, "add", "-f", ".env");
    write(here, ".env", "mine\n");
    await expect(back()).rejects.toThrow(".env is there already");
    expect(await stateOf(here)).toEqual(was);
    write(here, "changed", "mine\n");
    await expect(back()).rejects.toThrow("has changed since");
    for (const [name, text] of [
      ["changed", "mine\n"],
      [".env", "mine\n"],
    ] as const)
      expect(read(here, name)).toBe(text);
  });

  test("another branch, or one with other commits, does not go back there", async () => {
    const then = { ...was, branch: "fix" };
    git(folder, "commit", "-q", "--amend", "-m", "Other");
    expect(await goesOnFrom(folder, then)).toBe(false);
    git(folder, "reset", "-q", was.head);
    expect(await goesOnFrom(folder, then)).toBe(true);
    git(folder, "checkout", "-qb", "other");
    expect(await goesOnFrom(folder, then)).toBe(false);
  });
});

test("a repository inside this one stays where it is", async () => {
  mkdirSync(join(here, "inner"));
  git(join(here, "inner"), "init", "-q");
  write(join(here, "inner"), "file", "inner\n");
  git(join(here, "inner"), "add", ".");
  git(join(here, "inner"), "commit", "-qm", "Inner");
  write(here, "new", "new\n");
  const { folder } = await send("Inner");
  expect(git(folder, "status", "--porcelain")).toBe("?? new");
});

test("conflicts are not sent", async () => {
  git(here, "checkout", "-qb", "other");
  write(here, "changed", "one\n");
  git(here, "commit", "-qam", "One");
  git(here, "checkout", "-q", "main");
  write(here, "changed", "two\n");
  git(here, "commit", "-qam", "Two");
  expect(() => git(here, "merge", "other")).toThrow();
  await expect(send("Merge")).rejects.toThrow("conflicts");
});

test("a repository is found by its first commit, from a folder in it or a worktree of it", async () => {
  const { roots, within } = (await repositoryOf(join(here, "src")))!;
  expect(within).toBe("src/");
  const { folder } = await send("Worktree");
  const other = join(home, "other");
  git(home, "init", "-q", other);
  expect(await findRepository([other, join(home, "none"), join(folder, "src")], roots, "deck")).toBe(there);
  expect(await findRepository([other], roots, "deck")).toBeUndefined();
});

test("a title becomes a name that every program takes", () => {
  expect(slugOf("Fix: the Café/login…")).toBe("fix-the-cafe-login");
  expect(slugOf("修复登录")).toBe("continued");
  expect(slugOf("word ".repeat(20))).toBe("word-".repeat(8).slice(0, -1));
});
