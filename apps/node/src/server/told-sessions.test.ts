import { expect, test } from "bun:test";
import type { Session } from "@veynode/protocol";

import { ToldSessions } from "./told-sessions";

const one = (id: string, title = id): Session => ({
  ...{ id, agent: "claude", cwd: "/work", title, status: "idle" },
  ...{ createdAt: 1, updatedAt: 1 },
});
const ids = ({ sessions, gone }: ReturnType<ToldSessions["since"]>) => [sessions.map(({ id }) => id), gone];

test("a page that comes back gets what has changed and gone since its last hello, also what nobody was told of", () => {
  const told = new ToldSessions();
  const first = told.since(undefined, [one("a"), one("b"), one("c")]);
  expect(ids(first)).toEqual([["a", "b", "c"], undefined]);
  const second = told.since(first.toldAs, [one("a"), one("b", "new"), one("d")]);
  expect(ids(second)).toEqual([["b", "d"], ["c"]]);
  expect(ids(told.since(second.toldAs, [one("a"), one("b", "new"), one("d")]))).toEqual([[], []]);
  // Another page was away for longer.
  expect(ids(told.since(first.toldAs, [one("a"), one("b", "new"), one("d")]))).toEqual([["b", "d"], ["c"]]);
});

test("what changed and is as before again is told too: the page may have heard only the first of it", () => {
  const told = new ToldSessions();
  const { toldAs } = told.since(undefined, [one("a"), one("b")]);
  told.touch("a");
  // A draft is told of, and is in no list.
  told.touch("draft");
  expect(ids(told.since(toldAs, [one("a"), one("b")]))).toEqual([["a"], ["draft"]]);
});

test("whoever had another run of the node, or says what makes no sense, gets all of them", () => {
  const { toldAs } = new ToldSessions().since(undefined, [one("a")]);
  const told = new ToldSessions();
  const run = told.since(undefined, [one("a")]).toldAs!.split(".")[0];
  for (const said of [toldAs, "", run, `${run}.`, `${run}.99`, `${run}.-1`, `${run}.x`])
    expect(ids(told.since(said, [one("a")]))).toEqual([["a"], undefined]);
});
