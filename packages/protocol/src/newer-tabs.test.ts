import { expect, test } from "bun:test";

import { placeAmongAll, putNewerIn, setNewerApart } from "./newer-tabs";
import type { Bench, BenchTab } from "./session";

const old = (id: string): BenchTab => ({ id, kind: "blank" });
const disk = (id: string): BenchTab => ({ id, kind: "disk", path: "/" });

test("a page from before a kind of tab gets none of it, and a new one has all in their order", () => {
  const bench: Bench = { canReopen: true, tabs: [disk("a"), old("b"), disk("c"), disk("d"), old("e"), disk("f")] };
  const told = setNewerApart(bench);
  expect(told.tabs).toEqual([old("b"), old("e")]);
  expect(putNewerIn(told)).toEqual(bench);
  // From a node that does not know of it.
  expect(putNewerIn(bench)).toEqual(bench);
});

test("where a page drops a tab holds also among those that it does not see", () => {
  const others = [disk("a"), old("b"), disk("c"), old("d"), disk("e")];
  expect([0, 1, 2].map((to) => placeAmongAll(others, to))).toEqual([1, 3, 5]);
});
