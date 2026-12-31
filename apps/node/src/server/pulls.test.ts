import { expect, test } from "bun:test";

import type { BranchChat } from "../acp/branch";
import { pulls, type Said } from "./pulls";

const chat = (id: string, branch: string, updatedAt: number, rest: Partial<BranchChat> = {}): BranchChat => ({
  id,
  branch,
  folder: "/shop",
  repository: "/shop/.git",
  createdAt: 0,
  updatedAt,
  ...rest,
});
const said = (more: object): Said => ({
  data: {
    repository: {
      defaultBranchRef: { name: "trunk" },
      pullRequests: {
        nodes: [
          {
            number: 7,
            state: "OPEN",
            isDraft: false,
            isCrossRepository: false,
            mergedAt: null,
            commits: { nodes: [] },
            ...more,
          },
        ],
      },
    },
  },
});

test("only the chat used last on a branch has its pull request, and the usual branches are not asked about", async () => {
  const asked: string[] = [];
  const of = pulls(async (_folder, branch) => {
    asked.push(branch);
    return said({});
  });
  const chats = [chat("old", "fix", 1), chat("new", "fix", 2), chat("on-main", "main", 3)];
  expect(await of(chats)).toEqual({ new: { number: 7, state: "open" } });
  expect(asked).toEqual(["fix"]);
});

test("an answer holds until a minute is over or a turn has ended", async () => {
  let time = 1000;
  let asked = 0;
  const of = pulls(
    async () => {
      asked++;
      return said({});
    },
    () => time,
  );
  await of([chat("a", "fix", 1)]);
  await of([chat("a", "fix", 1)]);
  expect(asked).toBe(1);
  time += 10;
  await of([chat("a", "fix", 1, { endedAt: time })]);
  expect(asked).toBe(2);
  time += 61_000;
  await of([chat("a", "fix", 1)]);
  expect(asked).toBe(3);
});

test("counts the checks, and leaves out what is closed, a fork's, or merged before the chat", async () => {
  const contexts = [
    { __typename: "CheckRun", status: "COMPLETED", conclusion: "FAILURE" },
    { __typename: "CheckRun", status: "IN_PROGRESS", conclusion: null },
    { __typename: "StatusContext", state: "SUCCESS" },
  ];
  const one = async (more: object) => (await pulls(async () => said(more))([chat("a", "fix", 1, { createdAt: 50 })])).a;
  expect(
    await one({ commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: contexts } } } }] } }),
  ).toEqual({ number: 7, state: "open", checks: { total: 3, failed: 1, running: 1 } });
  expect(await one({ state: "CLOSED" })).toBeUndefined();
  expect(await one({ isCrossRepository: true })).toBeUndefined();
  expect(await one({ state: "MERGED", mergedAt: new Date(10).toISOString() })).toBeUndefined();
  expect(await one({ state: "MERGED", mergedAt: new Date(100).toISOString() })).toEqual({ number: 7, state: "merged" });
});
