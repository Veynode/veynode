import { expect, test } from "bun:test";
import type { BenchTab } from "@veynode/protocol";

import { Bench } from "../bench";
import { AtWork } from "./at-work";

const desktop: BenchTab = { id: "desktop", kind: "desktop" };
const app = (id: string): BenchTab => ({ id, kind: "app", appId: id, title: "Phone", server: "phones" });

function setup(tabs: BenchTab[] = []) {
  const bench = new Bench(tabs, () => {});
  const told: (string | null)[] = [];
  const atWork = new AtWork(bench, (tab) => told.push(tab));
  return { bench, told, atWork, shown: () => bench.state.tabs.map(({ id }) => id) };
}

test("what the agent uses has a tab, which stays closed for the turn once the person has closed it", () => {
  const { bench, told, atWork, shown } = setup();
  atWork.uses(app("a"));
  atWork.uses(app("a"));
  expect([shown(), told]).toEqual([["a"], ["a"]]);
  bench.close(["a"]);
  atWork.uses(app("a"));
  expect(shown()).toEqual([]);
  atWork.end();
  atWork.uses(app("a"));
  expect([shown(), told]).toEqual([["a"], ["a", null, "a"]]);
  bench.end();
});

test("a screen is said to be used and gets no tab", () => {
  const { bench, told, atWork, shown } = setup();
  atWork.uses(desktop);
  expect([shown(), told]).toEqual([[], ["desktop"]]);
  bench.end();
});

test("an App that comes anew takes the place of the one before, but not of one the person has opened", () => {
  const { bench, atWork, shown } = setup([app("theirs")]);
  atWork.uses(app("first"));
  atWork.uses(app("second"));
  expect(shown()).toEqual(["theirs", "second"]);
  bench.end();
});

test("an App that goes on by itself keeps one tab, also the person's, which stays theirs", () => {
  const { bench, told, atWork, shown } = setup([app("theirs")]);
  atWork.uses(app("next"), true);
  atWork.uses(app("next"));
  expect([shown(), told]).toEqual([["theirs"], ["theirs"]]);
  expect(bench.state.tabs[0]).toMatchObject({ appId: "next" });
  expect(bench.state.tabs[0]?.byAgent).toBeUndefined();
  atWork.end();
  atWork.uses(app("again"), true);
  expect(shown()).toEqual(["theirs"]);
  bench.end();
});

test("those from the turns before go once the agent uses something else, but not those of this turn", () => {
  const { bench, atWork, shown } = setup([app("theirs")]);
  atWork.uses(app("first"));
  atWork.end();
  expect(shown()).toEqual(["theirs", "first"]);
  atWork.uses({ ...app("phone"), server: "others" } as BenchTab);
  expect(shown()).toEqual(["theirs", "phone"]);
  atWork.uses(desktop);
  expect(shown()).toEqual(["theirs", "phone"]);
  bench.end();
});

/** With what the agent does to open a page. */
function withPages(tabs?: BenchTab[]) {
  const all = setup(tabs);
  const { bench, atWork } = all;
  const opens = (url: string) => {
    const id = bench.openWeb(url);
    atWork.opens(bench.state.tabs.find((tab) => tab.id === id) as Extract<BenchTab, { kind: "web" }>);
    return id;
  };
  return { ...all, opens };
}

test("a page the agent opens takes the place of its earlier one of the same site, whatever its port here", () => {
  const { bench, atWork, shown, opens } = withPages();
  const theirs = bench.openWeb("http://localhost:5173/theirs");
  opens("http://localhost:5173/a");
  atWork.end();
  const other = opens("https://example.com/");
  expect(shown()).toHaveLength(3);
  const last = opens("http://127.0.0.1:3000/");
  expect(shown()).toEqual([theirs, other, last]);
  bench.end();
});

test("with the end of a turn only the page used last stays, and those the person has gone to", () => {
  const { bench, atWork, shown, opens } = withPages();
  const [a, b, c] = [opens("http://localhost:1/"), opens("http://localhost:2/"), opens("http://localhost:3/")];
  bench.keep(c);
  atWork.uses(bench.state.tabs.find(({ id }) => id === a)!);
  expect(shown()).toEqual([a, b, c]);
  atWork.end();
  expect(shown()).toEqual([a, c]);
  // One without a page changes nothing.
  atWork.uses(desktop);
  atWork.end();
  expect(shown()).toEqual([a, c]);
  // Whoever brings one back wants it.
  bench.reopen(b);
  const d = opens("http://localhost:4/");
  opens("https://example.com/");
  atWork.looksAt(d);
  atWork.end();
  expect(new Set(shown())).toEqual(new Set([b, c, d]));
  bench.end();
});

test("a page the person has only looked at stays through the turns, and goes after the day of rest", () => {
  const { bench, atWork, shown, opens } = withPages();
  const looked = opens("http://localhost:1/");
  bench.see(looked);
  atWork.end();
  const next = opens("http://localhost:2/");
  atWork.end();
  expect(shown()).toEqual([looked, next]);
  atWork.rests(0, 24 * 60 * 60_000);
  expect(shown()).toEqual([]);
  bench.end();
});

test("after a day of rest the pages and Apps of the agent go, also those from before the node started anew", () => {
  const before = withPages([app("theirs")]);
  before.atWork.uses(app("phone"));
  before.opens("http://localhost:1/");
  const { bench, atWork, shown } = setup(before.bench.state.tabs);
  const hour = 60 * 60_000;
  atWork.rests(0, 23 * hour);
  expect(shown()).toHaveLength(3);
  atWork.rests(0, 24 * hour);
  expect(shown()).toEqual(["theirs"]);
  before.bench.end();
  bench.end();
});
