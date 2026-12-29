import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  commitsOf,
  findRepository,
  goesOnFrom,
  hiddenIn,
  isClean,
  known,
  layBack,
  pack,
  pointersIn,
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

test("a file that was changed right after it was committed comes as it is, also when it is as long as before", async () => {
  write(here, "kept", "1\n");
  git(here, "commit", "-qam", "One");
  write(here, "kept", "2\n");
  await Bun.sleep(1100);
  const { folder } = await send("Quick");
  expect(read(folder, "kept")).toBe("2\n");
});

test("with nothing to send there is still a folder, and a second one of that name gets a number", async () => {
  const first = await send("Same");
  const second = await send("Same");
  expect([first, second].map(({ folder }) => folder.split("/").at(-1))).toEqual(["deck-same", "deck-same-2"]);
  await second.undo();
  expect(existsSync(second.folder)).toBe(false);
  expect(git(there, "branch", "--format=%(refname:short)").split("\n")).toEqual(["main", "same"]);
  // Git takes no branch beside others that are under its name.
  git(there, "branch", "docs/login");
  expect((await send("Docs")).folder).toEndWith("deck-docs-2");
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
    write(folder, "kept", "committed\n");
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

  test("what is staged and in no file is not lost", async () => {
    write(here, "kept", "staged\n");
    git(here, "add", "kept");
    write(here, "kept", "kept\n");
    expect(await stateOf(here)).toEqual(was);
    await expect(back()).rejects.toThrow("staged");
    expect(git(here, "show", ":kept")).toBe("staged");
    write(here, "kept", "staged\n");
    was = await stateOf(here);
    await back();
  });

  test("the files are as they were when Git is locked, before or in the middle", async () => {
    write(folder, "changed", "changed there\n");
    // One that Git ignores and was told to take all the same.
    write(folder, ".env", "theirs\n");
    git(folder, "add", "-f", ".env");
    git(folder, "commit", "-qam", "Second");
    const lock = join(here, ".git", "index.lock");
    writeFileSync(lock, "");
    await expect(back()).rejects.toThrow("index.lock");
    rmSync(lock);
    expect(await stateOf(here)).toEqual(was);
    // The files are laid out before the branch is.
    const branch = join(here, ".git", "refs", "heads", "main.lock");
    writeFileSync(branch, "");
    await expect(back()).rejects.toThrow("main.lock");
    rmSync(branch);
    expect(await stateOf(here)).toEqual(was);
    expect(existsSync(join(here, ".env"))).toBe(false);
    await back();
    expect(read(here, "changed")).toBe("changed there\n");
  });

  test("a file takes the place of a folder, and a folder that of a link, but not of what Git ignores in them", async () => {
    symlinkSync("src", join(folder, "link"));
    await back();
    was = await stateOf(here);
    rmSync(join(folder, "src"), { recursive: true });
    write(folder, "src", "a file now\n");
    rmSync(join(folder, "link"));
    mkdirSync(join(folder, "link"));
    write(folder, "link/one", "in a folder now\n");

    write(here, "src/.env", "mine\n");
    await expect(back()).rejects.toThrow("src is there already");
    expect(read(here, "src/.env")).toBe("mine\n");
    expect(await stateOf(here)).toEqual(was);
    rmSync(join(here, "src/.env"));
    await back();
    expect(read(here, "src")).toBe("a file now\n");
    expect(read(here, "link/one")).toBe("in a folder now\n");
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

test("whatever is changed on the way, both are the same after each of many moves", async () => {
  let seed = 11;
  const upTo = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const isFile = (path: string) => {
    try {
      return lstatSync(path).isFile();
    } catch {
      return false;
    }
  };
  const namesIn = (folder: string) =>
    git(folder, "-c", "core.quotePath=false", "ls-files", "--cached", "--others", "--exclude-standard")
      .split("\n")
      .filter((name) => name !== ".gitignore" && isFile(join(folder, name)));
  const change = (folder: string) => {
    const names = namesIn(folder);
    const name = names[upTo(names.length)];
    const one = join(folder, name ?? "other");
    [
      () => {
        const added = `new ä${upTo(9)}`;
        if (!existsSync(join(folder, added))) write(folder, added, `${seed}`);
      },
      () => writeFileSync(one, `${seed}\n`),
      () => rmSync(one, { force: true }),
      () => name && chmodSync(one, upTo(2) ? 0o755 : 0o644),
      () => {
        rmSync(one, { force: true });
        mkdirSync(one);
        write(one, "in", "in\n");
      },
      () => git(folder, "add", "--all"),
      () => {
        git(folder, "add", "--all");
        git(folder, "commit", "-q", "--allow-empty", "-m", `${seed}`);
      },
    ][upTo(7)]!();
  };

  let [from, to] = [(await send("Often")).folder, here];
  let [left, came] = [await stateOf(to), await stateOf(from)];
  for (const folder of [from, to]) write(folder, ".env", folder);
  for (let i = 0; i < 12; i++) {
    for (let n = 0; n < 4; n++) change(from);
    expect(await goesOnFrom(from, came)).toBe(true);
    const before = git(from, "status", "--porcelain");
    await layBack(to, left, await pack(from, await known(to, await commitsOf(from))));
    const [there, now] = [await stateOf(from), await stateOf(to)];
    expect([now.head, now.tree]).toEqual([there.head, there.tree]);
    expect(git(from, "status", "--porcelain")).toBe(before);
    for (const folder of [from, to]) expect(read(folder, ".env")).toBe(folder);
    [from, to, left, came] = [to, from, there, now];
  }
}, 30_000);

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
  expect(await findRepository({ roots, name: "deck" }, [other, join(home, "none"), join(folder, "src")])).toBe(there);
  expect(await findRepository({ roots, name: "deck" }, [other])).toBeUndefined();

  // Of several: the one at the same place in the home folder, the one with the same name, the one used last.
  const [copy, last] = [join(home, "copy"), join(home, "last")];
  for (const one of [copy, last]) git(home, "clone", "-q", here, one);
  const used = [last, copy];
  expect(await findRepository({ roots, name: "copy", fromHome: "last" }, used, home)).toBe(last);
  expect(await findRepository({ roots, name: "copy" }, used, home)).toBe(copy);
  expect(await findRepository({ roots, name: "none" }, used, home)).toBe(last);
  expect(await findRepository({ roots, name: "copy", fromHome: "copy" }, [], home)).toBe(copy);

  // One without files of its own has them in its worktrees.
  const bare = join(home, "bare");
  git(home, "clone", "-q", "--bare", here, join(bare, ".bare"));
  git(join(bare, ".bare"), "worktree", "add", "-q", join(bare, "work"), "main");
  const worktree = await findRepository({ roots, name: "deck" }, [join(bare, "work")]);
  expect(worktree).toBe(join(bare, "work"));
  expect(await isClean(worktree!)).toBe(true);
  if (process.platform !== "darwin") return;
  // Not where macOS would ask somebody who is not there, unless a chat has worked in it.
  mkdirSync(join(home, "Documents"));
  const kept = join(home, "Documents", "deck");
  git(home, "clone", "-q", here, kept);
  const asked = { roots, name: "deck", fromHome: "Documents/deck" };
  expect(await findRepository(asked, [], home)).toBeUndefined();
  expect(await findRepository(asked, [kept], home)).toBe(kept);
});

test("a title becomes a name that every program takes", () => {
  expect(slugOf("Fix: the Café/login…")).toBe("fix-the-cafe-login");
  expect(slugOf("修复登录")).toBe("continued");
  expect(slugOf("word ".repeat(20))).toBe("word-".repeat(8).slice(0, -1));
});

test("what is in the middle of a merge or a rebase stays where it is, and is no place for another chat", async () => {
  git(here, "checkout", "-qb", "other");
  write(here, "kept", "other\n");
  git(here, "commit", "-qam", "Other");
  git(here, "checkout", "-q", "main");
  git(here, "merge", "--no-ff", "--no-commit", "other");
  await expect(send("Merge")).rejects.toThrow("A merge has begun");
  git(here, "merge", "--abort");
  git(here, "checkout", "-q", "other");
  const edit = {
    ...process.env,
    GIT_SEQUENCE_EDITOR: `${process.execPath} -e "require('fs').writeFileSync(process.argv[1], 'break\\n')"`,
  };
  Bun.spawnSync(["git", ...ME, "rebase", "-i", "HEAD~1"], { cwd: here, env: edit });
  expect(await isClean(here)).toBe(false);
  await expect(send("Rebase")).rejects.toThrow("A rebase has begun");
});

test("what Git does not tell of its own is named: repositories within, and files it is not to look at", async () => {
  expect(await hiddenIn(here)).toEqual([]);
  git(here, "-c", "protocol.file.allow=always", "submodule", "add", "-q", there, "lib");
  git(here, "commit", "-qm", "Lib");
  mkdirSync(join(here, "own"));
  git(join(here, "own"), "init", "-q");
  write(join(here, "own"), "file", "mine\n");
  git(here, "update-index", "--skip-worktree", "changed", "kept");
  git(here, "update-index", "--assume-unchanged", "gone");
  write(here, "changed", "only here\n");
  write(here, "gone", "only here\n");
  expect((await hiddenIn(here)).toSorted()).toEqual(["changed", "gone", "lib", "own"]);
  expect(git(here, "ls-files", "-v", "changed")).toBe("S changed");
});

test("files that Git LFS did not bring are named", async () => {
  write(here, ".gitattributes", "*.bin filter=lfs -text\n");
  write(here, "a.bin", "version https://git-lfs.github.com/spec/v1\noid sha256:0\nsize 4\n");
  write(here, "b.bin", "real");
  const { folder } = await send("Large");
  expect(await pointersIn(folder)).toEqual(["a.bin"]);
});

test("two files that would be one there do not go, and nothing is left of them", async () => {
  git(there, "config", "core.ignorecase", "true");
  const blob = git(here, "hash-object", "-w", "kept");
  git(here, "config", "core.ignorecase", "false");
  git(here, "update-index", "--add", "--cacheinfo", `100644,${blob},KEPT`);
  // Where they are two, as on Linux, the second would else count as deleted.
  write(here, "KEPT", read(here, "kept"));
  git(here, "commit", "-qm", "Two");
  await expect(send("Case")).rejects.toThrow("would be the same file");
  expect(git(there, "branch", "--list", "case")).toBe("");
});

test("nothing goes while files are still on their way into the folder", async () => {
  mkdirSync(join(here, ".veynode-coming-1"));
  write(here, ".veynode-coming-1/half", "ha");
  await expect(send("Half")).rejects.toThrow("still on their way");
});
