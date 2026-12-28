import { expect, test } from "bun:test";

import { Ranking } from "./ranking";

const paths = (all: Record<string, number>) => Object.entries(all).map(([address, ms]) => ({ address, ms }));

test("the fastest and most even way comes first", () => {
  const ranking = new Ranking(1);
  for (const jumpy of [10, 60, 10, 60, 10])
    ranking.measured(paths({ relay: 120, wifi: 30, jumpy, cable: 1, gone: Infinity }));
  expect(ranking.order).toEqual(["cable", "wifi", "jumpy", "relay"]);
  ranking.measured(paths({ relay: 120, wifi: 30 }));
  expect(ranking.order).toEqual(["wifi", "relay"]);
});

test("another line is worth it only when it is much faster, and in use only after some rounds", () => {
  const ranking = new Ranking(5);
  ranking.measured(paths({ a: 20, b: 25, c: 1, d: 3 }));
  expect(ranking.better(undefined)).toBe("c");
  expect(ranking.better("a")).toBe("c");
  expect(ranking.better("d")).toBeUndefined();
  const others = new Ranking(5);
  const round = (a: number, b: number) => {
    others.measured(paths({ a, b }));
    return others.challenger("a");
  };
  expect([round(20, 20), round(20, 20)]).toEqual([undefined, undefined]);
  // Slow by chance, once.
  expect([round(80, 20), round(20, 20), round(20, 20)]).toEqual([undefined, undefined, undefined]);
  const late = Array.from({ length: 6 }, () => round(200, 20));
  expect(late.indexOf("b")).toBeGreaterThanOrEqual(2);
});

test("a way that lost much is left out until all others did too", () => {
  const ranking = new Ranking(1);
  ranking.measured(paths({ a: 1, b: 10 }));
  ranking.poor("a");
  expect(ranking.better(undefined)).toBe("b");
  ranking.poor("b");
  expect(ranking.better(undefined)).toBe("a");
});
