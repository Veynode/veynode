import {
  addressOf,
  type Bench as BenchState,
  type BenchTab,
  type PageIcon,
  type TerminalSignIn,
} from "@veynode/protocol";

/** How long a closed tab can come back, as it was. */
const REOPEN_MS = 60_000;

/** `left`: the ids of those that stood before it, also of closed ones, which may be back first. */
type Closed = { tab: BenchTab; left: Set<string>; timer: Timer };

/** With the port: two dev servers are two sites. */
const siteOf = (url: string): string => (URL.canParse(url) ? new URL(url).host : "");

function asTheirs(tab: BenchTab): BenchTab {
  const { byAgent: _, seen: __, ...rest } = tab;
  return rest.kind === "file" ? asKept(rest) : rest;
}

type FileTab = Extract<BenchTab, { kind: "file" }>;
function asKept(tab: FileTab): FileTab {
  const { preview: _, ...rest } = tab;
  return rest;
}

/** The tabs beside a session. */
export class Bench {
  #tabs: BenchTab[];
  #closed: Closed[] = [];
  /** They are never saved: such an address can have a secret in it. */
  #signIns: TerminalSignIn[] = [];
  readonly #onChange: (tabs: BenchTab[], quiet?: boolean) => void;
  readonly #onGone: (tab: BenchTab) => void;

  /** `onGone`: a closed tab cannot come back any more. */
  constructor(
    tabs: BenchTab[],
    onChange: (tabs: BenchTab[], quiet?: boolean) => void,
    onGone: (tab: BenchTab) => void = () => {},
  ) {
    this.#tabs = tabs;
    this.#onChange = onChange;
    this.#onGone = onGone;
  }

  get state(): BenchState {
    const signIns = this.#signIns;
    return { tabs: this.#tabs, canReopen: this.#closed.length > 0, ...(signIns.length > 0 && { signIns }) };
  }

  /** Also the closed ones that can come back. */
  get all(): BenchTab[] {
    return [...this.#tabs, ...this.#closed.map(({ tab }) => tab)];
  }

  /** Goes to the tab with this id, or adds it. `instead`: the blank tab whose place it takes. */
  open(tab: BenchTab, instead?: string): string {
    const isBlank = (one: BenchTab) => one.id === instead && one.kind === "blank";
    const there = this.#tabs.some(({ id }) => id === tab.id);
    if (there && !this.#tabs.some(isBlank)) return tab.id;
    // It is here again: the closed one has nothing to come back to.
    this.#forget((closed) => closed.tab.id === tab.id);
    if (there) this.#set(this.#tabs.filter((one) => !isBlank(one)));
    else if (this.#tabs.some(isBlank)) this.#set(this.#tabs.map((one) => (isBlank(one) ? tab : one)));
    else this.#set([...this.#tabs, tab]);
    return tab.id;
  }

  /**
   * Goes to the tab of a file, or adds it. `isPreview`: it takes the place of the one that was looked at before, and that
   * tab stays the same one, wherever a page has it. Asked for without, it is not given to another file any more.
   */
  openFile(path: string, how: { isBrought: boolean; isPreview: boolean }, instead?: string): string {
    const file = { path, ...(how.isBrought && { brought: true as const }) };
    const files = this.#tabs.filter((tab) => tab.kind === "file");
    const there = files.find((tab) => tab.path === path);
    if (there) {
      const next = { ...(how.isPreview ? there : asKept(there)), ...file };
      if (!Bun.deepEquals(next, there)) this.change(there.id, () => next);
      return this.open(next, instead);
    }
    const last = how.isPreview ? files.find((tab) => tab.preview) : undefined;
    const id = how.isPreview ? `file-${crypto.randomUUID()}` : `file-${Bun.hash(path).toString(36)}`;
    const tab: FileTab = { id: last?.id ?? id, kind: "file", ...file, ...(how.isPreview && { preview: true }) };
    if (last) this.change(last.id, () => tab);
    return this.open(tab, instead);
  }

  /** Opens a tab for a web page. An address that has one already in that browser goes there. */
  openWeb(url = "", instead?: string, engine?: string): string {
    // As the browser writes it, once it is there.
    const address = url && addressOf(url);
    const there = this.#tabs.find(
      (tab) => tab.kind === "web" && address !== "" && tab.url === address && tab.engine === engine,
    );
    return this.open(
      there ?? { id: `web-${crypto.randomUUID()}`, kind: "web", url: address, ...(engine !== undefined && { engine }) },
      instead,
    );
  }

  /** The page of a tab is at another address now. Its icon stays while that is the same site. */
  moveWeb(id: string, url: string, title: string): void {
    this.change(id, (tab) => {
      // The page of a sign-in that has ended says so a moment later, with what the service gave in its address.
      if (tab.kind !== "web" || (tab.signIn && tab.signIn.is !== "going")) return tab;
      const { icon, ...rest } = tab;
      return { ...rest, url, title, ...(icon !== undefined && siteOf(url) === siteOf(tab.url) && { icon }) };
    });
  }

  /** A `disk` tab shows another folder. */
  go(id: string, path: string, of: string | undefined): void {
    this.change(id, (tab) => (tab.kind === "disk" ? { id, kind: "disk", path, ...(of !== undefined && { of }) } : tab));
  }

  /** Null: the page has none. */
  setIcon(id: string, icon: PageIcon | null): void {
    const tab = this.all.find((one) => one.id === id);
    // Each device that shows the page anew says it once more.
    if (tab?.kind !== "web" || tab.icon?.png === icon?.png) return;
    const { icon: _, ...rest } = tab;
    this.change(id, () => ({ ...rest, ...(icon !== null && { icon }) }));
  }

  /** Undefined: the command in that terminal waits for none any more. */
  setSignIn(terminal: string, page: Omit<TerminalSignIn, "terminal"> | undefined): void {
    const before = this.#signIns.find((one) => one.terminal === terminal);
    if (before?.url === page?.url && before?.code === page?.code) return;
    const others = this.#signIns.filter((one) => one !== before);
    this.#signIns = page ? [...others, { terminal, ...page }] : others;
    this.#onChange(this.#tabs);
  }

  close(ids: string[]): void {
    const closed = this.#tabs.flatMap((tab, at) => (ids.includes(tab.id) ? [{ tab, at }] : []));
    if (closed.length === 0) return;
    const gone: BenchTab[] = [];
    for (const { tab, at } of closed) {
      // There is nothing in it to come back to.
      if (tab.kind === "blank") continue;
      // Whoever closes it wants an end to what the agent does there.
      if (tab.kind === "far_terminal" || (tab.kind === "terminal" && tab.runs)) {
        gone.push(tab);
        continue;
      }
      const timer = setTimeout(() => {
        this.#forget((one) => one.tab.id === tab.id);
        this.#onChange(this.#tabs);
        this.#onGone(tab);
      }, REOPEN_MS);
      const before = this.#closed.flatMap((one) => (one.left.has(tab.id) ? [] : [one.tab]));
      const left = new Set([...this.#tabs.slice(0, at), ...before].map(({ id }) => id));
      this.#closed.push({ tab, left, timer });
    }
    this.#set(this.#tabs.filter(({ id }) => !ids.includes(id)));
    for (const tab of gone) this.#onGone(tab);
  }

  /** The agent has opened this tab: it may go by itself. */
  markByAgent(id: string): void {
    this.change(id, (tab) => ({ ...tab, byAgent: true }));
  }

  /** The person has looked at this tab: one of the agent's stays for as long as the chat is in use. */
  see(id: string): void {
    if (this.all.some((tab) => tab.id === id && tab.byAgent && !tab.seen))
      this.change(id, (tab) => ({ ...tab, seen: true }));
  }

  /** The person wants this tab, whoever has opened it. */
  keep(id: string): void {
    if (this.all.some((tab) => tab.id === id && tab.byAgent)) this.change(id, asTheirs);
  }

  /** A tab comes from another bench. */
  take(taken: BenchTab): string {
    const tab = asTheirs(taken);
    this.#forget((closed) => closed.tab.id === tab.id);
    this.#set([...this.#tabs.filter(({ id }) => id !== tab.id), tab]);
    return tab.id;
  }

  /** Takes a tab away for good, closed or not. */
  drop(id: string): void {
    if (!this.all.some((tab) => tab.id === id)) return;
    this.#forget(({ tab }) => tab.id === id);
    this.#set(this.#tabs.filter((tab) => tab.id !== id));
  }

  /** A tab that another device has closed meanwhile stays closed. */
  move(id: string, to: number): void {
    const tab = this.#tabs.find((one) => one.id === id);
    if (tab) this.#set(this.#tabs.filter((one) => one !== tab).toSpliced(to, 0, tab));
  }

  /** A tab says something else of itself now, closed or not. `quiet`: may wait to be written until it settles. */
  change(id: string, to: (tab: BenchTab) => BenchTab, quiet = false): void {
    const changed = (tab: BenchTab) => (tab.id === id ? to(tab) : tab);
    this.#closed = this.#closed.map((one) => ({ ...one, tab: changed(one.tab) }));
    this.#set(this.#tabs.map(changed), quiet);
  }

  /** `id`: not the one that was closed last, but this one. It may never have been closed, or be back already. */
  reopen(id?: string): string {
    if (id !== undefined && this.#tabs.some((tab) => tab.id === id)) return id;
    const last = id === undefined ? this.#closed.at(-1) : this.#closed.find(({ tab }) => tab.id === id);
    if (!last)
      throw new Error(
        id === undefined ? "There is no closed tab to reopen" : "This tab is gone. It could come back for a minute",
      );
    this.#forget((one) => one === last);
    const at = this.#tabs.findLastIndex((tab) => last.left.has(tab.id)) + 1;
    // Whoever brings it back wants it.
    this.#set(this.#tabs.toSpliced(at, 0, asTheirs(last.tab)));
    return last.tab.id;
  }

  /** What was closed cannot come back from now on, and ends. */
  dropClosed(): void {
    const closed = this.#closed;
    this.#forget(() => true);
    for (const { tab } of closed) this.#onGone(tab);
  }

  end(): void {
    this.#forget(() => true);
  }

  #forget(which: (closed: Closed) => boolean): void {
    this.#closed = this.#closed.filter((closed) => {
      if (!which(closed)) return true;
      clearTimeout(closed.timer);
      return false;
    });
  }

  #set(tabs: BenchTab[], quiet = false): void {
    this.#tabs = tabs;
    this.#onChange(tabs, quiet);
  }
}
