import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  existsSync,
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

import { envFilesOf, envToGive, installOf, putEnv } from "./moving-env";

let home: string;
let here: string;
let there: string;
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
  const given = await envToGive(here, [".env", "npm.log", "../there/.env"]);
  expect(given.toSorted((a, b) => a.path.localeCompare(b.path))).toEqual([
    { path: ".env", data: btoa(".env") },
    { path: "apps/web/.env.local" },
  ]);
});

test("they come where Git ignores them too, over nothing and to nowhere else, and it is said which are missing", async () => {
  write(there, ".env", "mine");
  symlinkSync(home, join(there, "out"));
  write(there, ".gitignore", ".env*\n!.env.seen\n");
  const data = btoa("sent");
  const wanted = [".env", "apps/web/.env", ".env.seen", "../.env", "out/.env", "none/.env", ".git/new", ".env.kept"];
  const left = await putEnv(
    there,
    wanted.map((path) => ({ path, ...(path !== ".env.kept" && { data }) })),
  );
  expect(left).toEqual([".env.seen", "../.env", "out/.env", "none/.env", ".git/new", ".env.kept"]);
  expect(readFileSync(join(there, ".env"), "utf8")).toBe("mine");
  expect(readFileSync(join(there, "apps/web/.env"), "utf8")).toBe("sent");
  expect(existsSync(join(home, ".env"))).toBe(false);
});

test("the nearest lock file says how packages are installed, and none outside the repository", () => {
  write(home, "yarn.lock");
  expect(installOf(here, "apps/web/")).toBeUndefined();
  write(here, "pnpm-lock.yaml");
  expect(installOf(here, "apps/web/")).toBe("pnpm install");
  write(here, "apps/web/bun.lock");
  expect(installOf(here, "apps/web/")).toBe("bun install");
  expect(installOf(here, "")).toBe("pnpm install");
});
