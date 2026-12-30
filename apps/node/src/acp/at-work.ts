import type { BenchTab } from "@veynode/protocol";

import type { Bench } from "../bench";

/** How long a chat rests before what its agent has opened there goes. */
const RESTED_MS = 24 * 60 * 60_000;

const isLocal = (host: string) => /^(localhost|.+\.localhost|127(\.\d+){3}|0\.0\.0\.0|\[::1\])$/.test(host);

/** What agents serve is on another port each time, so all of this computer is one site here. */
function siteOf(url: string): string | undefined {
  if (!URL.canParse(url)) return undefined;
  const { hostname, origin } = new URL(url);
  return isLocal(hostname) ? "localhost" : origin;
}

/**
 * What the agent uses now, for the person to watch: it has a tab beside the chat from then on, and pages bring that to
 * the front where it is in nobody's way. A screen gets none: pages show it in a small window, and the person opens its
 * tab to take over. One that the person closes stays closed for the rest of the turn. They do not
 * add up: those from the turns before go with the first one of a new turn, all web pages but the last with the end of a
 * turn, and the rest once the chat has rested for a day. That is only for tabs that are `byAgent`, which the node keeps
 * with them: none that the person has opened or gone to.
 */
export class AtWork {
  readonly #bench: Bench;
  readonly #onChange: (tab: string | null) => void;
  #tab: string | null = null;
  /** In this turn, the one used last at the end. */
  readonly #used = new Set<string>();

  constructor(bench: Bench, onChange: (tab: string | null) => void) {
    this.#bench = bench;
    this.#onChange = onChange;
  }

  get tab(): string | null {
    return this.#tab;
  }

  uses(tab: BenchTab): void {
    const { id } = tab;
    const isThere = this.#bench.state.tabs.some((one) => one.id === id);
    const isScreen = tab.kind === "desktop" || tab.kind === "screen";
    // The person has closed it.
    if (!isScreen && !isThere && this.#used.has(id)) return;
    this.#isUsed(id);
    if (!isScreen && !isThere) this.#bench.open({ ...tab, byAgent: true });
    if (this.#tab !== id) this.#onChange((this.#tab = id));
    // Web pages have rules of their own.
    const mine = this.#mine.filter((old) => old.id !== id && old.kind !== "web");
    // The server has brought the same App anew: one is enough.
    const isSameApp = (old: BenchTab) => old.kind === "app" && tab.kind === "app" && old.server === tab.server;
    for (const old of mine.filter(isSameApp)) this.#bench.drop(old.id);
    // The person may still want one: these can be brought back.
    this.#close(mine.filter((old) => !isSameApp(old) && !this.#used.has(old.id)));
  }

  /** The agent has opened a tab for a web page: the ones it opened for the same site in the turns before go. */
  opens({ id, url }: Extract<BenchTab, { kind: "web" }>): void {
    this.#bench.markByAgent(id);
    const site = siteOf(url);
    this.#close(
      this.#mine.filter(
        (old) =>
          old.kind === "web" &&
          old.id !== id &&
          !this.#used.has(old.id) &&
          site !== undefined &&
          siteOf(old.url) === site,
      ),
    );
    this.#isUsed(id);
  }

  /** The agent looks at a page: nothing for the person to watch, but it may be the one it used last. */
  looksAt(id: string): void {
    if (this.#mine.some((tab) => tab.id === id)) this.#isUsed(id);
  }

  /** The turn is over. Of the web pages only the one used last stays. */
  end(): void {
    const pages = this.#mine.filter(({ kind }) => kind === "web");
    const last = [...this.#used].findLast((id) => pages.some((page) => page.id === id));
    this.#used.clear();
    if (this.#tab !== null) this.#onChange((this.#tab = null));
    // In a turn without any, the one from before is still what the person was told of.
    if (last !== undefined) this.#close(pages.filter(({ id }) => id !== last));
  }

  /** Nothing goes on in this chat. `since`: when that began. */
  rests(since: number, now = Date.now()): void {
    if (now - since < RESTED_MS) return;
    this.#close(this.#mine.filter(({ kind }) => kind === "web" || kind === "app"));
  }

  get #mine(): BenchTab[] {
    return this.#bench.state.tabs.filter(({ byAgent }) => byAgent);
  }

  #isUsed(id: string): void {
    this.#used.delete(id);
    this.#used.add(id);
  }

  #close(tabs: BenchTab[]): void {
    this.#bench.close(tabs.map(({ id }) => id));
  }
}
