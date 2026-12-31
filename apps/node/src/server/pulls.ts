/**
 * The pull request of the branch a chat worked on, for the lists, by GitHub's own command `gh`, which has the person's
 * sign-in. Only asked while a page shows a list. Without `gh`, without a sign-in or without GitHub there is none.
 */

import type { Pull } from "@veynode/protocol";

import type { BranchChat } from "../acp/branch";
import { answerOf, find } from "../programs";

/** What is asked at most at once, of the branches that were used last, and so many at a time. */
const MOST_BRANCHES = 20;
const AT_ONCE = 4;
/** So long an answer holds, unless a turn on that branch has ended since. */
const HOLDS_MS = 60_000;
const TIMEOUT_MS = 15_000;
/** Nobody asks for what these have: the pull requests from them are of other branches. */
const USUAL = new Set(["main", "master"]);

const QUERY = `query($owner: String!, $name: String!, $branch: String!) {
  repository(owner: $owner, name: $name) {
    defaultBranchRef { name }
    pullRequests(headRefName: $branch, first: 10, orderBy: { field: CREATED_AT, direction: DESC }) {
      nodes {
        number state isDraft isCrossRepository mergedAt
        commits(last: 1) { nodes { commit { statusCheckRollup { contexts(first: 100) { nodes {
          __typename
          ... on CheckRun { status conclusion }
          ... on StatusContext { state }
        } } } } } }
      }
    }
  }
}`;

type Context =
  | { __typename: "CheckRun"; status: string; conclusion: string | null }
  | { __typename: "StatusContext"; state: string };

type Found = {
  number: number;
  state: "OPEN" | "CLOSED" | "MERGED";
  isDraft: boolean;
  isCrossRepository: boolean;
  mergedAt: string | null;
  commits: { nodes: { commit: { statusCheckRollup: { contexts: { nodes: Context[] } } | null } }[] };
};

export type Said = {
  data: { repository: { defaultBranchRef: { name: string } | null; pullRequests: { nodes: Found[] } } };
};

/** Runs `gh` in a folder. Undefined: it cannot say. */
async function askGitHub(folder: string, branch: string): Promise<Said | undefined> {
  const program = find("gh");
  if (!program) return undefined;
  // Set while Git runs one of its hooks. They would turn it to that repository.
  const env = {
    ...process.env,
    GIT_DIR: undefined,
    GIT_WORK_TREE: undefined,
    GH_PROMPT_DISABLED: "1",
    GH_NO_UPDATE_NOTIFIER: "1",
    NO_COLOR: "1",
  };
  const command = [program, "api", "graphql", "-F", "owner={owner}", "-F", "name={repo}"];
  const answer = await answerOf([...command, "-f", `branch=${branch}`, "-f", `query=${QUERY}`], env, TIMEOUT_MS, {
    cwd: folder,
  });
  return answer?.code === 0 ? (JSON.parse(answer.out) as Said) : undefined;
}

const passes = new Set(["SUCCESS", "NEUTRAL", "SKIPPED"]);

/** How one check went. */
function checkOf(context: Context): "passed" | "running" | "failed" {
  if (context.__typename === "StatusContext") {
    const { state } = context;
    return state === "SUCCESS" ? "passed" : state === "PENDING" || state === "EXPECTED" ? "running" : "failed";
  }
  if (context.status !== "COMPLETED") return "running";
  return passes.has(context.conclusion ?? "") ? "passed" : "failed";
}

/** The newest of the branch in this repository: a fork may have one of the same name, which is somebody else's. */
function pullIn({ data: { repository } }: Said, branch: string): (Pull & { mergedAt?: number }) | undefined {
  if (branch === repository.defaultBranchRef?.name) return undefined;
  const found = repository.pullRequests.nodes.find((one) => !one.isCrossRepository);
  if (!found || found.state === "CLOSED") return undefined;
  const { number } = found;
  if (found.state === "MERGED") return { number, state: "merged", mergedAt: Date.parse(found.mergedAt ?? "") };
  const checks = (found.commits.nodes[0]?.commit.statusCheckRollup?.contexts.nodes ?? []).map(checkOf);
  const failed = checks.filter((one) => one === "failed").length;
  return {
    number,
    state: found.isDraft ? "draft" : "open",
    ...(checks.length > 0 && {
      checks: { total: checks.length, failed, running: checks.filter((one) => one === "running").length },
    }),
  };
}

export function pulls(ask = askGitHub, now = Date.now) {
  const kept = new Map<string, { at: number; answer: Promise<ReturnType<typeof pullIn>> }>();

  const of = ({ folder, repository, branch }: BranchChat, ended: number) => {
    const key = `${repository}\n${branch}`;
    const before = kept.get(key);
    if (before && now() - before.at < HOLDS_MS && ended <= before.at) return before.answer;
    const answer = ask(folder, branch)
      .then((said) => said && pullIn(said, branch))
      .catch(() => undefined);
    kept.set(key, { at: now(), answer });
    return answer;
  };

  /** By the chat: of several on one branch only the one that was used last has it. */
  return async (chats: BranchChat[]): Promise<Record<string, Pull>> => {
    const last = new Map<string, BranchChat & { ended: number }>();
    for (const chat of chats.toSorted((one, other) => other.updatedAt - one.updatedAt)) {
      const key = `${chat.repository}\n${chat.branch}`;
      const ended = chat.endedAt ?? 0;
      const newer = last.get(key);
      if (newer) newer.ended = Math.max(newer.ended, ended);
      else if (!USUAL.has(chat.branch)) last.set(key, { ...chat, ended });
    }
    const asked = [...last.values()].slice(0, MOST_BRANCHES);
    const found: Record<string, Pull> = {};
    for (let i = 0; i < asked.length; i += AT_ONCE)
      await Promise.all(
        asked.slice(i, i + AT_ONCE).map(async (chat) => {
          const pull = await of(chat, chat.ended);
          if (!pull) return;
          const { mergedAt, ...shown } = pull;
          // Merged before the chat began: an earlier use of the name.
          if (mergedAt !== undefined && mergedAt < chat.createdAt) return;
          found[chat.id] = shown;
        }),
      );
    return found;
  };
}
