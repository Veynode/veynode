import type { SessionEntry, SessionUpdate } from "@veynode/protocol";
import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { branchAfter } from "./branch";
import { Log } from "./log";

const root = realpathSync(mkdtempSync(join(tmpdir(), "branch-")));
afterAll(() => rmSync(root, { recursive: true }));

const git = (cwd: string, ...args: string[]) =>
  Bun.spawnSync(["git", "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd });
const [shop, tree, other] = ["shop", "tree", "other"].map((name) => join(root, name)) as [string, string, string];
for (const folder of [shop, other]) {
  mkdirSync(folder);
  git(folder, "init", "-q", "-b", "main");
  git(folder, "commit", "-q", "--allow-empty", "-m", "first");
}
git(shop, "worktree", "add", "-q", "-b", "fix/login", tree);
writeFileSync(join(tree, "a.ts"), "");

const logOf = (...calls: object[]): Log => {
  const log = new Log("/nowhere/events.jsonl");
  calls.forEach((call, i) => {
    const update = { sessionUpdate: "tool_call", toolCallId: `${i}`, title: "", ...call } as SessionUpdate;
    log.add({ seq: i + 1, at: i, ...({ type: "update", update } satisfies SessionEntry) });
  });
  return log;
};
const after = (log: Log, before?: string) => branchAfter(log, 0, { cwd: shop, noFolder: false, before });

test("the branch is that of the worktree the agent changed files in", () => {
  const log = logOf(
    { kind: "edit", locations: [{ path: join(tree, "a.ts") }] },
    { kind: "execute", rawInput: { command: `cat ${shop}/x ${other}/y` } },
  );
  expect(after(log)).toEqual({ worksIn: tree, branch: "fix/login" });
});

test("another repository that was read says nothing", () => {
  expect(after(logOf({ kind: "execute", rawInput: { command: `ls ${other}` } }))).toEqual({
    worksIn: shop,
    branch: "main",
  });
});

test("a turn that worked nowhere reads where the chat worked before", () => {
  expect(after(logOf(), tree)).toEqual({ worksIn: tree, branch: "fix/login" });
});

test("on no branch, and in a folder nobody chose", () => {
  git(other, "checkout", "-q", "--detach");
  expect(branchAfter(logOf(), 0, { cwd: other, noFolder: false, before: undefined }).branch).toBe("");
  expect(branchAfter(logOf(), 0, { cwd: shop, noFolder: true, before: undefined })).toEqual({});
});
