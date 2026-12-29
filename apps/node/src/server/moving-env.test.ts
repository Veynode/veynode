import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  envDifferences,
  envFilesOf,
  envToGive,
  hashesOf,
  installOf,
  lockKeyOf,
  mustBeAsAsked,
  putEnv,
  wantsOf,
} from "./moving-env";

let home: string;
let here: string;
let there: string;
const sha = (text: string) => new Bun.CryptoHasher("sha256").update(text).digest("hex");
const write = (folder: string, name: string, text = name) => writeFileSync(join(folder, name), text);

beforeEach(() => {
  home = realpathSync(mkdtempSync(join(tmpdir(), "veynode-env-")));
  [here, there] = [join(home, "here"), join(home, "there")];
  for (const folder of [here, there]) {
    mkdirSync(join(folder, "apps", "web"), { recursive: true });
    Bun.spawnSync(["git", "init", "-q"], { cwd: folder });
    write(folder, ".gitignore", ".env*\n!.env.example\nnode_modules\n*.log\n");
    write(folder, "apps/web/index.ts");
    Bun.spawnSync(["git", "add", "."], { cwd: folder });
  }
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

test("only files with settings that Git ignores are named, and only those the person wants are read", async () => {
  for (const name of [".env", "apps/web/.env.local", ".env.example", "npm.log"]) write(here, name);
  mkdirSync(join(here, "node_modules", "one"), { recursive: true });
  write(here, "node_modules/one/.env");
  expect((await envFilesOf(here)).toSorted()).toEqual([".env", "apps/web/.env.local"]);
  const hashes = hashesOf(here, [...(await envFilesOf(here)).toSorted(), "npm.log"]);
  expect(envToGive(here, hashes, [".env", "npm.log", "../there/.env"])).toEqual([
    { path: ".env", hash: sha(".env"), data: btoa(".env") },
    { path: "apps/web/.env.local", hash: sha("apps/web/.env.local") },
  ]);
  write(here, ".env", "just now");
  expect(() => envToGive(here, hashes, [".env"])).toThrow("has just changed");
});

test("they come where Git ignores them too, over nothing and to nowhere else, and it is said which are missing", async () => {
  write(there, ".env", "mine");
  symlinkSync(home, join(there, "out"));
  write(there, ".gitignore", ".env*\n!.env.seen\n");
  const data = btoa("sent");
  const wanted = [".env", "apps/web/.env", ".env.seen", "../.env", "out/.env", "none/.env", ".git/new", ".env.kept"];
  const { left, undo } = await putEnv(
    there,
    wanted.map((path) => ({ path, hash: sha("sent"), ...(path !== ".env.kept" && { data }) })),
  );
  expect(left).toEqual([".env.seen", "../.env", "out/.env", "none/.env", ".git/new", ".env.kept"]);
  expect(readFileSync(join(there, ".env"), "utf8")).toBe("mine");
  expect(readFileSync(join(there, "apps/web/.env"), "utf8")).toBe("sent");
  expect(existsSync(join(home, ".env"))).toBe(false);
  undo();
  expect(existsSync(join(there, "apps/web/.env"))).toBe(false);
  expect(readFileSync(join(there, ".env"), "utf8")).toBe("mine");
});

test("one that is there is only replaced when it is the one the person was asked about, and all of it comes back", async () => {
  write(there, ".env", "old");
  chmodSync(join(there, ".env"), 0o640);
  const env = [{ path: ".env", hash: sha("new"), data: btoa("new"), over: sha("old") }];
  mustBeAsAsked(there, env);
  const { left, undo } = await putEnv(there, env);
  expect(left).toEqual([]);
  expect(readFileSync(join(there, ".env"), "utf8")).toBe("new");
  expect(statSync(join(there, ".env")).mode & 0o777).toBe(0o640);
  undo();
  expect(readFileSync(join(there, ".env"), "utf8")).toBe("old");
  write(there, ".env", "changed there");
  expect(() => mustBeAsAsked(there, env)).toThrow("has changed there");
  expect((await putEnv(there, env)).left).toEqual(["the changes in .env"]);
  expect(readFileSync(join(there, ".env"), "utf8")).toBe("changed there");
  expect(readdirSync(join(there, ".git")).filter((name) => name.startsWith("veynode-"))).toEqual([]);
});

test("of env files only what the person does not know is told, by what both had last", () => {
  const is = (here: string, there: string, was?: string) =>
    envDifferences({ a: here }, { a: there }, was === undefined ? {} : { a: was }).map((one) => one.is);
  expect(is("1", "1")).toEqual([]);
  expect(is("1", "-")).toEqual(["new"]);
  expect(is("2", "1", "1")).toEqual(["changed"]);
  expect(is("2", "-", "1")).toEqual(["changed"]);
  expect(is("2", "3", "1")).toEqual(["both"]);
  expect(is("1", "3", "1")).toEqual([]);
  // The two were never the same, so that is how it is to be.
  expect(is("1", "3")).toEqual([]);
  // A folder or a link of that name is never replaced.
  expect(is("2", "?", "1")).toEqual([]);
});

test("the nearest lock file says how packages are installed, and none outside the repository", () => {
  write(home, "yarn.lock");
  expect(installOf(here, "apps/web/")).toBeUndefined();
  write(here, "pnpm-lock.yaml");
  expect(installOf(here, "apps/web/")).toBe("pnpm install");
  write(here, "apps/web/bun.lock");
  expect(installOf(here, "apps/web/")).toBe("bun install");
  expect(installOf(here, "")).toBe("pnpm install");
  const before = lockKeyOf(here, "");
  expect(lockKeyOf(here, "")).toBe(before!);
  write(here, "pnpm-lock.yaml", "one more");
  expect(lockKeyOf(here, "")).not.toBe(before!);
});

test("a package that somebody adds is seen anywhere in a repository, and one that is installed is not", async () => {
  write(here, "package.json", "{}");
  const before = await wantsOf(here);
  mkdirSync(join(here, "node_modules", "one"), { recursive: true });
  write(here, "node_modules/one/package.json");
  write(here, "bun.lock");
  expect(await wantsOf(here)).toBe(before);
  write(here, "apps/web/package.json");
  expect(await wantsOf(here)).not.toBe(before);
});
