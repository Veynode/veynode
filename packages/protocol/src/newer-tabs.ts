import type { Bench, BenchTab } from "./session";

/**
 * Tabs of a kind that came after others. A page from before cannot draw one, and nothing of the rest then: so they are
 * told beside `tabs`, where only a page looks that knows of `newer`, since 133. It has them back in their places.
 */
const NEWER: ReadonlySet<string> = new Set<BenchTab["kind"]>(["disk", "plan", "subagent", "far_terminal", "far"]);
const isNewer = ({ kind }: BenchTab): boolean => NEWER.has(kind);

export function setNewerApart(bench: Bench): Bench {
  const newer = bench.tabs.flatMap((tab, at) => (isNewer(tab) ? [{ at, tab }] : []));
  return newer.length === 0 ? bench : { ...bench, tabs: bench.tabs.filter((tab) => !isNewer(tab)), newer };
}

export function putNewerIn({ newer = [], ...bench }: Bench): Bench {
  const tabs = [...bench.tabs];
  for (const { at, tab } of newer) tabs.splice(at, 0, tab);
  return { ...bench, tabs };
}

/** The place that a page means which does not see the newer ones among these. */
export function placeAmongAll(tabs: BenchTab[], to: number): number {
  const next = tabs.filter((tab) => !isNewer(tab))[to];
  return next ? tabs.indexOf(next) : tabs.length;
}
