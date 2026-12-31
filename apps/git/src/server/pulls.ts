/** The pull request of a branch on GitHub, by GitHub's own command `gh`, which has the person's sign-in. */

import type { PullCheck, PullRequest, PullState } from "../git";
import { explain, GitError } from "./command";

const TIMEOUT_MS = 30_000;
/** How `gh` ends when nobody is signed in. */
const SIGNED_OUT = 4;

const QUERY = `query($owner: String!, $name: String!, $branch: String!) {
  repository(owner: $owner, name: $name) {
    defaultBranchRef { name }
    squashMergeAllowed mergeCommitAllowed rebaseMergeAllowed
    pullRequests(headRefName: $branch, first: 10, orderBy: { field: CREATED_AT, direction: DESC }) {
      nodes {
        number title url state isDraft isCrossRepository headRefOid baseRefName mergeable mergeStateStatus reviewDecision
        reviewThreads(first: 100) { nodes { isResolved isOutdated } }
        commits(last: 1) { nodes { commit { statusCheckRollup { contexts(first: 100) { nodes {
          __typename
          ... on CheckRun { name status conclusion startedAt completedAt detailsUrl }
          ... on StatusContext { context state targetUrl }
        } } } } } }
      }
    }
  }
}`;

/** Runs `gh` in a folder. It fails instead of asking. */
export async function gh(cwd: string, args: string[]): Promise<string> {
  const child = Bun.spawn(["gh", ...args], {
    cwd,
    env: { ...process.env, GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1", NO_COLOR: "1" },
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    windowsHide: true,
    timeout: TIMEOUT_MS,
  });
  const [output, errors, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (child.signalCode) throw new GitError("GitHub took too long to answer");
  if (code !== 0) throw new GitError(explain(errors, output) || "GitHub did not do it", code, output);
  return output;
}

/** A remote's address is one of github.com. */
export const isGitHub = (url: string): boolean =>
  /^(https:\/\/([^@/]+@)?|ssh:\/\/git@|git@)(ssh\.)?github\.com[:/]/.test(url);

/** `branch`: its name on GitHub. `head`: the commit it is at here. */
export async function pullState(cwd: string, branch: string, head: string): Promise<PullState> {
  if (!Bun.which("gh")) return { kind: "no_gh" };
  try {
    const said = await gh(cwd, [
      "api",
      "graphql",
      ...["-F", "owner={owner}", "-F", "name={repo}", "-f", `branch=${branch}`, "-f", `query=${QUERY}`],
    ]);
    return readPull(JSON.parse(said), branch, head);
  } catch (error) {
    if (error instanceof GitError && error.code === SIGNED_OUT) return { kind: "signed_out" };
    throw error;
  }
}

type Context =
  | {
      __typename: "CheckRun";
      name: string;
      status: string;
      conclusion: string | null;
      startedAt: string | null;
      completedAt: string | null;
      detailsUrl: string | null;
    }
  | { __typename: "StatusContext"; context: string; state: string; targetUrl: string | null };

type Node = {
  number: number;
  title: string;
  url: string;
  state: "OPEN" | "CLOSED" | "MERGED";
  isDraft: boolean;
  isCrossRepository: boolean;
  headRefOid: string;
  baseRefName: string;
  mergeable: string;
  mergeStateStatus: string;
  reviewDecision: string | null;
  reviewThreads: { nodes: { isResolved: boolean; isOutdated: boolean }[] };
  commits: { nodes: { commit: { statusCheckRollup: { contexts: { nodes: Context[] } } | null } }[] };
};

export type Answer = {
  data: {
    repository: {
      defaultBranchRef: { name: string } | null;
      squashMergeAllowed: boolean;
      mergeCommitAllowed: boolean;
      rebaseMergeAllowed: boolean;
      pullRequests: { nodes: Node[] };
    };
  };
};

export function readPull({ data: { repository } }: Answer, branch: string, head: string): PullState {
  const base = repository.defaultBranchRef?.name;
  if (!base || branch === base) return { kind: "none" };
  // A fork may have a branch of the same name: that one is somebody else's, unless it has the commit that is here.
  const node = repository.pullRequests.nodes.find((one) => !one.isCrossRepository || one.headRefOid === head);
  // One that is over says nothing about commits made since.
  if (!node || node.state === "CLOSED" || (node.state === "MERGED" && node.headRefOid !== head))
    return { kind: "absent", base };
  const checks = (node.commits.nodes[0]?.commit.statusCheckRollup?.contexts.nodes ?? []).map(checkOf);
  const pull: PullRequest = {
    number: node.number,
    title: node.title,
    url: node.url,
    merged: node.state === "MERGED",
    head: node.headRefOid,
    base: node.baseRefName,
    checks,
    comments: node.reviewThreads.nodes.filter((one) => !one.isResolved && !one.isOutdated).length,
    merge: mergeOf(node),
    method: repository.squashMergeAllowed ? "squash" : repository.mergeCommitAllowed ? "merge" : "rebase",
  };
  return { kind: "pull", pull };
}

function mergeOf({ mergeable, isDraft, mergeStateStatus, reviewDecision }: Node): PullRequest["merge"] {
  if (mergeable === "CONFLICTING") return "conflicts";
  if (isDraft) return "draft";
  if (mergeStateStatus === "BEHIND") return "behind";
  if (mergeStateStatus === "BLOCKED")
    return reviewDecision === "REVIEW_REQUIRED" || reviewDecision === "CHANGES_REQUESTED" ? "review" : "blocked";
  // Others mean that GitHub is still working it out.
  return ["CLEAN", "UNSTABLE", "HAS_HOOKS"].includes(mergeStateStatus) ? "ready" : "unknown";
}

function checkOf(context: Context): PullCheck {
  if (context.__typename === "StatusContext") {
    const { state } = context;
    return {
      name: context.context,
      state: state === "SUCCESS" ? "passed" : state === "PENDING" || state === "EXPECTED" ? "running" : "failed",
      url: context.targetUrl ?? undefined,
    };
  }
  const { name, status, conclusion, startedAt, completedAt, detailsUrl } = context;
  const passed = conclusion === "SUCCESS" || conclusion === "NEUTRAL" || conclusion === "SKIPPED";
  return {
    name,
    state: status !== "COMPLETED" ? "running" : passed ? "passed" : "failed",
    url: detailsUrl ?? undefined,
    started: startedAt ? Date.parse(startedAt) : undefined,
    ended: completedAt ? Date.parse(completedAt) : undefined,
  };
}
