import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { inHome, type Project, projectOf, sameProject } from "./projects";

const base = realpathSync(mkdtempSync(join(tmpdir(), "veynode-projects-")));
const [mac, mini] = [join(base, "mac"), join(base, "mini")];
afterAll(() => rmSync(base, { recursive: true, force: true }));

const projectIn = (folder: string) => projectOf(folder, mini);
const sameIn = (project: Project, used: string[]) => sameProject(project, used, mini);

function git(folder: string, ...args: string[]) {
  const who = ["-c", "user.name=Mara", "-c", "user.email=mara@example.com", "-c", "commit.gpgsign=false"];
  const { success, stderr } = Bun.spawnSync(["git", ...who, ...args], { cwd: folder, stderr: "pipe" });
  if (!success) throw new Error(stderr.toString());
}
function repository(folder: string): string {
  mkdirSync(join(folder, "src/page"), { recursive: true });
  writeFileSync(join(folder, "src/page/name"), folder);
  git(folder, "init", "--quiet");
  git(folder, "add", ".");
  git(folder, "commit", "--quiet", "-m", "First");
  return folder;
}
function clone(from: string, to: string): string {
  git(base, "clone", "--quiet", from, to);
  return to;
}
function plain(folder: string): string {
  mkdirSync(folder, { recursive: true });
  return folder;
}

test("a project is known by its history, not by its name or its place", async () => {
  const shop = repository(join(mac, "shop"));
  const there = clone(shop, join(mini, "code/store"));
  const other = repository(join(mini, "shop"));
  const project = (await projectIn(shop))!;
  expect(project.within).toBe("");
  expect(await sameIn(project, [other, plain(join(mini, "notes")), join(mini, "gone"), there])).toBe(there);
  // `~/shop` is there too, but another one.
  expect(await sameIn({ ...project, fromHome: "shop" }, [other])).toBeNull();
});

test("a folder in it is the same one there, or its top where that is missing", async () => {
  const app = repository(join(mac, "app"));
  const there = clone(app, join(mini, "app"));
  const page = (await projectIn(join(app, "src/page")))!;
  expect(page.within).toBe("src/page");
  expect(await sameIn(page, [there])).toBe(join(there, "src/page"));
  // It was worked in elsewhere in it.
  expect(await sameIn(page, [join(there, "src")])).toBe(join(there, "src/page"));
  rmSync(join(there, "src/page"), { recursive: true });
  expect(await sameIn(page, [there])).toBe(there);
});

test("of several copies and worktrees it is the one used last, by the name it is used under", async () => {
  const site = repository(join(mac, "site"));
  const [one, two] = [clone(site, join(mini, "one")), clone(site, join(mini, "two"))];
  git(one, "worktree", "add", "--quiet", "-b", "fix", join(mini, "one-fix"));
  const project = (await projectIn(site))!;
  expect(await sameIn(project, [two, one])).toBe(two);
  expect(await sameIn(project, [join(mini, "one-fix"), two])).toBe(join(mini, "one-fix"));
  symlinkSync(two, join(mini, "link"));
  expect(await sameIn(project, [join(mini, "link"), one])).toBe(join(mini, "link"));
});

test("one that nobody has worked in is found at the same place in the home folder", async () => {
  const lib = repository(join(mini, "code/lib"));
  const project = (await projectIn(lib))!;
  expect(project.fromHome).toBe("code/lib");
  expect(await sameIn(project, [])).toBe(lib);
  if (process.platform !== "darwin") return;
  // macOS would ask somebody who is not there.
  const kept = repository(join(mini, "Documents/kept"));
  expect(await sameIn((await projectIn(kept))!, [])).toBeNull();
});

test("no project: a folder without Git, one without a commit, one that is gone, and all of a home folder in Git", async () => {
  const empty = plain(join(mini, "empty"));
  git(empty, "init", "--quiet");
  for (const folder of [plain(join(mini, "loose")), empty, join(mini, "never")])
    expect(await projectIn(folder)).toBeNull();
  git(mini, "init", "--quiet");
  git(mini, "commit", "--quiet", "--allow-empty", "-m", "Settings");
  expect(await projectIn(join(mini, "loose"))).toBeNull();
});

test("a folder whose name begins with two dots is in the home folder, one beside it is not", () => {
  expect(inHome(join(mini, "..old/shop"), mini)).toBe("..old/shop");
  expect(inHome(mac, mini)).toBeUndefined();
  expect(inHome(mini, mini)).toBeUndefined();
});
