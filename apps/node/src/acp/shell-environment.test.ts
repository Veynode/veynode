import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ShellEnvironment, shellFiles } from "./shell-environment";

function shellOf(first: Record<string, string>) {
  const folder = mkdtempSync(join(tmpdir(), "veynode-shell-"));
  const file = join(folder, ".zshrc");
  const env: Record<string, string | undefined> = { HOME: "/home", OWN: "node" };
  let says: Record<string, string> | undefined = first;
  let reads = 0;
  const read = async () => (reads++, says);
  const shell = new ShellEnvironment(read, () => [file], env);
  const change = (now: typeof says) => {
    says = now;
    // Another size: two changes may come within one tick of the clock.
    writeFileSync(file, "#".repeat(reads + 1));
  };
  return { env, shell, change, reads: () => reads, end: () => rmSync(folder, { recursive: true }) };
}

test("the shell is asked again only once a file of it has changed, and once for all who wait", async () => {
  const { env, shell, change, reads, end } = shellOf({ MODEL: "devin" });
  await shell.fresh();
  await shell.fresh();
  expect([reads(), env.MODEL]).toEqual([1, "devin"]);
  change({ MODEL: "deepseek" });
  await Promise.all([shell.fresh(), shell.fresh()]);
  expect([reads(), env.MODEL, shell.version]).toEqual([2, "deepseek", 2]);
  // As when only an alias is another one: no agent has to start anew for that.
  change({ MODEL: "deepseek" });
  await shell.fresh();
  expect([reads(), shell.version]).toEqual([3, 2]);
  end();
});

test("what the shell no longer sets goes, and what the node has set itself stays", async () => {
  const { env, shell, change, end } = shellOf({ HOME: "/home", KEY: "old", PROXY: "shell" });
  await shell.fresh();
  env.PROXY = "changed by the node";
  change({ HOME: "/home" });
  await shell.fresh();
  expect(env).toEqual({ HOME: "/home", OWN: "node", PROXY: "changed by the node" });
  end();
});

test("a shell that says nothing leaves what was known", async () => {
  const { env, shell, change, reads, end } = shellOf({ KEY: "good" });
  await shell.fresh();
  change(undefined);
  await shell.fresh();
  await shell.fresh();
  expect([env.KEY, reads()]).toEqual(["good", 2]);
  end();
});

test("the files of zsh are where it is told to look, and the one that may tell it is at home", () => {
  expect(shellFiles("/bin/zsh", { ZDOTDIR: "/z" }, "/h")).toEqual(
    ["/h/.zshenv", "/z/.zshenv", "/z/.zprofile", "/z/.zshrc", "/z/.zlogin"].map((path) => join(path)),
  );
});
