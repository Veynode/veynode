import { expect, test } from "bun:test";
import { join } from "node:path";

import { eachInItsOwn, home, put, run, top } from "./for-tests";
import { type Answer, isGitHub, readPull } from "./pulls";
import { Repository } from "./repository";

eachInItsOwn();

type Node = Answer["data"]["repository"]["pullRequests"]["nodes"][number];

const node = (over: Partial<Node> = {}): Node => ({
  number: 7,
  title: "Fix",
  url: "https://github.com/o/n/pull/7",
  state: "OPEN",
  isDraft: false,
  isCrossRepository: false,
  headRefOid: "here",
  baseRefName: "main",
  mergeable: "MERGEABLE",
  mergeStateStatus: "CLEAN",
  reviewDecision: null,
  reviewThreads: { nodes: [] },
  commits: { nodes: [] },
  ...over,
});
const answer = (...nodes: Node[]): Answer => ({
  data: {
    repository: {
      defaultBranchRef: { name: "main" },
      squashMergeAllowed: false,
      mergeCommitAllowed: true,
      rebaseMergeAllowed: true,
      pullRequests: { nodes },
    },
  },
});
const read = (...nodes: Node[]) => readPull(answer(...nodes), "topic", "here");

test("a pull request that is over, or a fork's of the same name, leaves room for a new one", () => {
  const absent = { kind: "absent", base: "main" } as const;
  expect(read()).toEqual(absent);
  expect(read(node({ state: "CLOSED" }))).toEqual(absent);
  expect(read(node({ state: "MERGED", headRefOid: "before" }))).toEqual(absent);
  expect(read(node({ isCrossRepository: true, headRefOid: "theirs" }))).toEqual(absent);
  expect(read(node({ state: "MERGED" }))).toMatchObject({ pull: { merged: true } });
  expect(readPull(answer(), "main", "here")).toEqual({ kind: "none" });
});

test("checks and what is in the way of a merge", () => {
  const run = (name: string, status: string, conclusion: string | null) =>
    ({
      __typename: "CheckRun",
      name,
      status,
      conclusion,
      startedAt: null,
      completedAt: null,
      detailsUrl: null,
    }) as const;
  const contexts = [
    run("lint", "COMPLETED", "SKIPPED"),
    run("test", "COMPLETED", "TIMED_OUT"),
    run("build", "QUEUED", null),
    { __typename: "StatusContext", context: "deploy", state: "PENDING", targetUrl: null } as const,
  ];
  const state = read(
    node({
      commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: contexts } } } }] },
      reviewThreads: {
        nodes: [
          { isResolved: false, isOutdated: false },
          { isResolved: true, isOutdated: false },
        ],
      },
      mergeStateStatus: "BLOCKED",
      reviewDecision: "REVIEW_REQUIRED",
    }),
  );
  expect(state).toMatchObject({ pull: { comments: 1, merge: "review", method: "merge" } });
  if (state.kind !== "pull") throw new Error("No pull request");
  expect(state.pull.checks.map((check) => check.state)).toEqual(["passed", "failed", "running", "running"]);
  expect(read(node({ mergeable: "CONFLICTING" }))).toMatchObject({ pull: { merge: "conflicts" } });
  expect(read(node({ mergeStateStatus: "UNKNOWN" }))).toMatchObject({ pull: { merge: "unknown" } });
});

test("only addresses of github.com", () => {
  for (const url of ["git@github.com:o/n.git", "https://github.com/o/n", "ssh://git@ssh.github.com:443/o/n.git"])
    expect(isGitHub(url)).toBe(true);
  for (const url of ["https://github.com.example.org/o/n", "/tmp/origin", "git@gitlab.com:o/n.git"])
    expect(isGitHub(url)).toBe(false);
});

test("a merged branch goes here and there, but not with a commit that its pull request has not", async () => {
  const bare = join(home, "there.git");
  await run("init", "--quiet", "--bare", bare);
  const commit = async (text: string) => {
    put("a.txt", text);
    await run("add", "--all");
    await run("commit", "--quiet", `--message=${text}`);
  };
  await commit("1");
  await run("switch", "--quiet", "-c", "topic");
  await commit("2");
  // It reads as GitHub's, and nothing goes there: what is pushed goes to the folder, and the rest fails at once.
  await run("remote", "add", "origin", "git@github.com:o/n.git");
  await run("config", `url.${bare}.pushInsteadOf`, "git@github.com:o/n.git");
  await run("config", "core.sshCommand", "false");
  await run("push", "--quiet", "origin", "main", "topic");
  const repository = (await Repository.of(top))!;
  const head = await run("rev-parse", "HEAD");

  await expect(repository.deleteMergedBranch("topic", "0".repeat(40), "main")).rejects.toThrow(
    "not in the pull request",
  );
  await repository.deleteMergedBranch("topic", head, "main");
  expect(await run("branch", "--show-current")).toBe("main");
  expect(await run("branch", "--list", "topic")).toBe("");
  expect(await run("--git-dir", bare, "branch", "--list", "topic")).toBe("");
});
