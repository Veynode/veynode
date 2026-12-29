import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { isLaidOut, layOut, packAll, safeSettings, withoutSecret } from "./setup-git";

let place: string;
let from: string;
const id = "0f0e0d0c-0b0a-4908-8706-050403020100";
const run = (folder: string, ...args: string[]) => {
  const { stdout, stderr, exitCode } = Bun.spawnSync(["git", ...args], { cwd: folder });
  if (exitCode !== 0) throw new Error(stderr.toString());
  return stdout.toString().trim();
};
const commit = (folder: string, path: string, text: string) => {
  writeFileSync(join(folder, path), text);
  run(folder, "add", "--all");
  run(folder, "commit", "--quiet", "-m", path);
};

beforeEach(() => {
  place = realpathSync(mkdtempSync(join(tmpdir(), "veynode-setup-")));
  from = join(place, "from", "shop");
  mkdirSync(from, { recursive: true });
  run(from, "init", "--quiet", "--initial-branch=main");
  run(from, "config", "user.name", "Sam");
  run(from, "config", "user.email", "sam@example.com");
  commit(from, "a.txt", "one\n");
});
afterEach(() => rmSync(place, { recursive: true, force: true }));

async function bring(changes: boolean, to = join(place, "to")) {
  const file = join(place, "bundle");
  const packed = await packAll(from, file, { id, changes });
  const signal = new AbortController().signal;
  const { left } = await layOut({ folder: to, coming: join(place, ".coming"), file, id, signal }, packed);
  return { to, packed, left };
}

test("brings all branches, tags and what is not pushed, with what is not committed as it was", async () => {
  run(from, "switch", "--quiet", "-c", "other");
  commit(from, "b.txt", "only here\n");
  run(from, "tag", "v1");
  run(from, "switch", "--quiet", "main");
  run(from, "update-ref", "refs/remotes/origin/main", "HEAD");
  run(from, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
  run(from, "remote", "add", "origin", "https://sam:ghp_secret@example.com/shop.git");
  run(from, "config", "branch.main.remote", "origin");
  run(from, "config", "branch.main.merge", "refs/heads/main");
  commit(from, "c.txt", "not pushed\n");
  writeFileSync(join(from, "a.txt"), "changed\n");
  writeFileSync(join(from, "new.txt"), "new\n");
  const index = run(from, "status", "--porcelain");
  const { to } = await bring(true);
  expect(run(to, "status", "--porcelain")).toBe(index);
  expect(readFileSync(join(to, "a.txt"), "utf8")).toBe("changed\n");
  expect(run(to, "symbolic-ref", "HEAD")).toBe("refs/heads/main");
  for (const ref of ["main", "other", "v1", "refs/remotes/origin/main"])
    expect(run(to, "rev-parse", ref)).toBe(run(from, "rev-parse", ref));
  expect(run(to, "symbolic-ref", "refs/remotes/origin/HEAD")).toBe("refs/remotes/origin/main");
  expect(run(to, "rev-parse", "--abbrev-ref", "main@{upstream}")).toBe("origin/main");
  expect(run(to, "remote", "get-url", "origin")).toBe("https://example.com/shop.git");
  expect(run(to, "config", "user.email")).toBe("sam@example.com");
  expect(await isLaidOut(to, id)).toBe(true);
  // Nothing of ours stays, here or there.
  for (const one of [from, to]) expect(run(one, "for-each-ref", "refs/veynode")).toBe("");
  run(to, "fsck", "--strict");
});

test("leaves what is not committed when that is not wanted", async () => {
  writeFileSync(join(from, "a.txt"), "changed\n");
  const { to } = await bring(false);
  expect(readFileSync(join(to, "a.txt"), "utf8")).toBe("one\n");
  expect(run(to, "status", "--porcelain")).toBe("");
});

test("brings no secret of a remote and nothing that runs", async () => {
  run(from, "remote", "add", "origin", "https://ghp_token@example.com/shop.git?private_token=ghp_query");
  run(from, "remote", "set-url", "--push", "origin", "ssh://git:ghp_push@example.com/shop.git");
  run(from, "remote", "add", "bad", "ext::sh -c ghp_ext");
  run(from, "config", "branch.main.remote", "https://x:ghp_branch@example.com/shop.git");
  run(from, "config", "http.extraHeader", "Authorization: ghp_header");
  run(from, "config", "core.sshCommand", "touch ghp_ssh");
  run(from, "config", "filter.x.smudge", "touch ghp_filter");
  const hook = join(from, ".git", "hooks", "post-checkout");
  mkdirSync(join(from, ".git", "hooks"), { recursive: true });
  writeFileSync(hook, "#!/bin/sh\ntouch ghp_hook\n");
  chmodSync(hook, 0o755);
  const { to, packed } = await bring(true);
  expect(JSON.stringify(packed)).not.toContain("ghp_");
  const config = readFileSync(join(to, ".git", "config"), "utf8");
  expect(config).not.toContain("ghp_");
  expect(run(to, "remote")).toBe("origin");
  expect(run(to, "remote", "get-url", "--push", "origin")).toBe("ssh://git@example.com/shop.git");
  expect(existsSync(join(to, ".git", "hooks"))).toBe(false);
});

test("a folder with something in it stays as it is, and an empty one is filled", async () => {
  const to = join(place, "to");
  mkdirSync(to);
  await bring(true);
  expect(existsSync(join(to, "a.txt"))).toBe(true);
  rmSync(to, { recursive: true });
  mkdirSync(to);
  writeFileSync(join(to, "own.txt"), "mine\n");
  await expect(bring(true)).rejects.toThrow("There is something in");
  expect(readFileSync(join(to, "own.txt"), "utf8")).toBe("mine\n");
  expect(existsSync(join(to, "a.txt"))).toBe(false);
});

test("a history that was cut off, and a commit without a branch", async () => {
  commit(from, "b.txt", "two\n");
  commit(from, "c.txt", "three\n");
  const short = join(place, "short");
  run(place, "clone", "--quiet", "--depth=2", `file://${from}`, short);
  run(short, "switch", "--quiet", "--detach");
  from = short;
  const { to } = await bring(true);
  expect(run(to, "rev-list", "--count", "HEAD")).toBe("2");
  expect(run(to, "rev-parse", "HEAD")).toBe(run(short, "rev-parse", "HEAD"));
  expect(run(to, "rev-parse", "--abbrev-ref", "HEAD")).toBe("HEAD");
});

test("a copy that gets its history bit by bit cannot be packed", async () => {
  run(from, "config", "uploadpack.allowFilter", "true");
  const partial = join(place, "partial");
  run(place, "clone", "--quiet", "--filter=blob:none", `file://${from}`, partial);
  await expect(packAll(partial, join(place, "bundle"), { id, changes: true })).rejects.toThrow("all of its history");
});

test("takes passwords out of addresses, and leaves out what cannot be read", () => {
  expect(withoutSecret("https://a:b@example.com/x.git#c")).toBe("https://example.com/x.git");
  expect(withoutSecret("git@example.com:x.git")).toBe("git@example.com:x.git");
  expect(withoutSecret("ssh://git@example.com:22/x.git")).toBe("ssh://git@example.com:22/x.git");
  expect(withoutSecret("/srv/x.git")).toBe("/srv/x.git");
  expect(withoutSecret("own://a:b@example.com/x")).toBe("own://example.com/x");
  for (const url of ["a:b@example.com:x.git", "ext::sh", "--upload-pack=x", "https://a:b@"])
    expect(withoutSecret(url)).toBeUndefined();
  const writes: [string, string][] = [
    ["remote.o.url", "https://example.com"],
    ["remote.o.fetch", "+refs/heads/*:refs/heads/*"],
    ["remote.o.fetch", "+refs/heads/*:refs/remotes/o/*"],
    ["remote.o.uploadpack", "touch x"],
  ];
  expect(safeSettings(writes).map(([, value]) => value)).toEqual([
    "https://example.com",
    "+refs/heads/*:refs/remotes/o/*",
  ]);
});
