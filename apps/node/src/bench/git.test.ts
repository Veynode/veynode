import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { askGit } from "./git";

const base = realpathSync(mkdtempSync(join(tmpdir(), "veynode-git-")));
afterAll(() => rmSync(base, { recursive: true, force: true }));

test("a node that a hook of Git started asks about the folder, not about the hook's repository", async () => {
  const [hooked, asked] = [join(base, "hooked"), join(base, "asked")];
  for (const folder of [hooked, asked]) {
    mkdirSync(folder);
    expect((await askGit(folder, ["init", "--quiet"], { ms: 20_000 }))?.code).toBe(0);
  }
  const before = process.env.GIT_DIR;
  process.env.GIT_DIR = join(hooked, ".git");
  try {
    const answer = await askGit(asked, ["rev-parse", "--absolute-git-dir"], { ms: 20_000 });
    expect(answer?.out.trim()).toBe(join(asked, ".git"));
  } finally {
    if (before === undefined) delete process.env.GIT_DIR;
    else process.env.GIT_DIR = before;
  }
});
