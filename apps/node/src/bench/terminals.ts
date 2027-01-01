import { basename } from "node:path";

import { type BenchTab, type MainTerminal, readOutput } from "@veynode/protocol";

import type { Bench } from "../bench";
import { isWindows } from "../programs";
import { plainText } from "./plain-text";
import { SignIns } from "./sign-ins";
import type { Watching } from "./terminal";
import type { TerminalClient } from "./terminal-client";

const PREFIX = "terminal-";
const NAME = "Terminal";
const AGENTS = "Agent terminal";
const DEFAULT_TITLE = new RegExp(`^${NAME}(?: · .+)?(?: \\d+)?$`);

/**
 * The terminal that a session is, in no tab. `first`: typed into it once its shell is there. `onTitle`: a program in it
 * set its title (empty when cleared). `onReturn`: somebody has pressed Return in it.
 */
type Main = {
  id: string;
  first: string | undefined;
  onChange: (now: MainTerminal) => void;
  onTitle?: (title: string) => void;
  onReturn: () => void;
};

/** A shell that has said nothing more for this long has its prompt there, and listens. */
const PROMPT_MS = 250;
/** How often a command that was started is asked whether it waits for a secret by now. */
const ASK_MS = 100;
/** So long a shell has until a command can be typed into it. */
const TYPED_MS = 30_000;
/** How often it is asked whether a command is over, and how often in a row it has to be: a shell starts one at its prompt. */
const OVER_MS = 500;
const OVER_TIMES = 2;
/** So many of the last lines say what a secret is asked for. */
const LAST_LINES = 2;
const LONGEST_ASK = 500;
/** What fits in a small preview of a terminal. */
const LOOK_LINES = 40;
const LOOK_COLUMNS = 400;
const RETURN = "\r";
/** Takes away what stands behind the prompt: to its end, and from there back. PowerShell has other keys for it. */
const CLEAR = isWindows ? "\x1b[F\x1b[1;5H" : "\x05\x15";
/** A terminal takes no longer line, on a Mac. */
const LONGEST_LINE = 1000;

/** The name, or with the first number that makes it one of its own. */
export function nextTitle(name: string, taken: string[]): string {
  let title = name;
  for (let nth = 2; taken.includes(title); nth++) title = `${name} ${nth}`;
  return title;
}

/** A session's terminals, by their tabs in the bench, and the one it is itself. */
export class Terminals {
  readonly #cwd: string;
  readonly #bench: Bench;
  readonly #client: TerminalClient;
  readonly #main: Main | undefined;
  readonly #clean: (text: string) => string;
  #mainEnded = false;
  /** The pages that show it. */
  readonly #mainShown = new Set<Watching>();
  /** What is typed into a terminal as soon as its shell is there, once. */
  readonly #first = new Map<string, string>();
  /** Initial titles of bench terminal tabs, restored when a program clears its title. */
  readonly #defaults = new Map<string, string>();
  readonly #signIns: SignIns;
  /** Has all of them now. A page that shows one still does so through this one. */
  #heir: Terminals | undefined;

  constructor(
    cwd: string,
    bench: Bench,
    client: TerminalClient,
    main?: Main,
    clean: (text: string) => string = (text) => text,
  ) {
    this.#cwd = cwd;
    this.#bench = bench;
    this.#client = client;
    this.#main = main;
    this.#clean = clean;
    this.#signIns = new SignIns(bench, (id) => this.get(id).isAtPrompt());
    if (main?.first !== undefined) this.#first.set(main.id, main.first);
    if (main?.onTitle) this.#client.onTitle(main.id, (title) => this.#titleMain(title));
    for (const tab of bench.all) {
      if (tab.kind !== "terminal" || tab.runs) continue;
      if (DEFAULT_TITLE.test(tab.title)) this.#defaults.set(tab.id, tab.title);
      this.#hearTitle(tab.id);
    }
  }

  get main(): MainTerminal | undefined {
    return this.#main && { id: this.#main.id, ended: this.#mainEnded };
  }

  /** Also those whose tab was closed and can come back. */
  get ids(): string[] {
    const inTabs = this.#bench.all.flatMap(({ id, kind }) => (kind === "terminal" ? [id] : []));
    return this.#main ? [this.#main.id, ...inTabs] : inTabs;
  }

  /**
   * A new one, in a tab of its own. `command`: it stands behind the prompt, for the person to start. `cwd`: another folder
   * than the session's, which its name then says.
   */
  add(
    instead?: string,
    command?: string,
    { name = NAME, cwd }: { name?: string; cwd?: string | undefined } = {},
  ): string {
    const taken = this.#bench.all.flatMap((tab) => (tab.kind === "terminal" ? [tab.title] : []));
    const title = nextTitle(cwd === undefined ? name : `${name} · ${basename(cwd) || cwd}`, taken);
    const id = PREFIX + crypto.randomUUID();
    if (command !== undefined) this.#first.set(id, command);
    this.#defaults.set(id, title);
    this.#hearTitle(id);
    return this.#bench.open({ id, kind: "terminal", title, ended: false, ...(cwd !== undefined && { cwd }) }, instead);
  }

  /** One of the agent's own, in which only its commands run: see `OwnCommands`. `chat`: of that one elsewhere. */
  addOwn(name = AGENTS, chat?: string): string {
    const taken = this.#bench.all.flatMap((tab) => (tab.kind === "terminal" ? [tab.title] : []));
    const id = PREFIX + crypto.randomUUID();
    const title = nextTitle(name, taken);
    return this.#bench.open({ id, kind: "terminal", title, ended: false, runs: true, ...(chat && { chat }) });
  }

  /** Those, in their order. */
  own(chat?: string): { id: string; title: string }[] {
    return this.#bench.state.tabs.filter((tab) => tab.kind === "terminal" && tab.runs && tab.chat === chat) as {
      id: string;
      title: string;
    }[];
  }

  /** Has the command of `add` started, and not only typed in, by the first page that shows its terminal. */
  run(tabId: string): void {
    if (!this.#bench.state.tabs.some(({ id }) => id === tabId)) throw new Error("This terminal is closed");
    const first = this.#first.get(tabId);
    if (first === undefined)
      throw new Error("The command is in the terminal already. If it has not run, press Return there");
    if (!first.endsWith("\r")) this.#first.set(tabId, `${first}\r`);
  }

  /**
   * Runs a command in the terminal that the session is, where it was typed in at first. It may still stand there, whole
   * or not: it is typed anew. Where something runs already, that goes on.
   */
  async runMain(command: string): Promise<void> {
    const { id } = this.#main!;
    const first = this.#first.get(id);
    if (first === undefined) {
      if ((await this.get(id).isAtPrompt()) === false) return;
      const [shown] = this.#mainShown;
      if (!shown) throw new Error("Nobody has this terminal open");
      shown.type(new TextEncoder().encode(CLEAR + command + RETURN));
    } else if (!first.endsWith(RETURN)) this.#first.set(id, first + RETURN);
  }

  /** Waits for a command that `run` started. False: it is not known when it is over, or `isWanted` says no. */
  async isOver(tabId: string, isWanted: () => boolean): Promise<boolean> {
    for (let times = 0; times < OVER_TIMES;) {
      await Bun.sleep(OVER_MS);
      if (!isWanted()) return false;
      if (this.#first.has(tabId)) continue;
      const isAtPrompt = await this.get(tabId).isAtPrompt();
      if (isAtPrompt === undefined) return false;
      times = isAtPrompt ? times + 1 : 0;
    }
    return isWanted();
  }

  /** One comes from another session, with its shell. What is not typed into it yet, is. */
  take(tab: Extract<BenchTab, { kind: "terminal" }>, from: Terminals): string {
    const { id } = tab;
    const first = from.#first.get(id);
    from.#first.delete(id);
    from.#signIns.forget(id);
    const fallback = from.#defaults.get(id);
    from.#defaults.delete(id);
    if (first !== undefined) this.#first.set(id, first);
    const others = this.#bench.all.flatMap((one) => (one.kind === "terminal" && one.id !== id ? [one.title] : []));
    const title = others.includes(tab.title) ? nextTitle(NAME, others) : tab.title;
    if (fallback !== undefined) this.#defaults.set(id, others.includes(fallback) ? nextTitle(NAME, others) : fallback);
    this.#hearTitle(id);
    const cwd = tab.cwd ?? from.#cwd;
    return this.#bench.take({ ...tab, title, cwd: cwd === this.#cwd ? undefined : cwd });
  }

  /** All of them go on, with their shells, in a session that takes the place of this one and has their tabs. */
  goOnIn(next: Terminals): void {
    this.#heir = next;
    for (const [id, first] of this.#first) next.#first.set(id, first);
    this.#first.clear();
    for (const id of this.ids) this.#signIns.forget(id);
    // They tell that one from now on when their shell ends.
    for (const { id, kind } of next.#bench.state.tabs) if (kind === "terminal") next.get(id);
  }

  /** Takes a tab away again whose command nobody has seen. */
  takeBack(tabId: string): void {
    if (!this.#first.delete(tabId)) return;
    this.#bench.drop(tabId);
    // Its shell may be on its way.
    this.end(tabId);
  }

  get(tabId: string): ReturnType<TerminalClient["get"]> {
    if (this.#main?.id === tabId) return this.#getMain(this.#main);
    const tab = this.#bench.state.tabs.find(({ id }) => id === tabId);
    if (tab?.kind !== "terminal") throw new Error("This terminal is closed");
    const isOwn = tab.runs === true;
    const terminal = this.#client.get(tabId, tab.cwd ?? this.#cwd, (ended) => isOwn || this.#mark(tabId, ended), isOwn);
    // There is no prompt in it: it is free once nothing runs.
    const isFree = async () => (await terminal.ran())?.isOver ?? true;
    return this.#typing(tabId, isOwn ? { ...terminal, isAtPrompt: isFree } : terminal);
  }

  /** What a terminal printed. Undefined while nobody has looked at it, so there is no shell. */
  read(tabId: string): Promise<string | undefined> {
    return this.get(tabId).read();
  }

  /** The end of what it printed, for a small preview. Null while there is no shell. */
  async look(tabId: string): Promise<{ text: string; fullScreen: boolean } | null> {
    const output = await this.read(tabId);
    if (output === undefined) return null;
    const { lines, fullScreen } = plainText(output);
    const last = lines.slice(-LOOK_LINES).map((line) => line.slice(0, LOOK_COLUMNS));
    return { text: last.join("\n"), fullScreen };
  }

  /** Whether a program runs in one of its tabs, which would end with that. */
  async hasWork(): Promise<boolean> {
    for (const tab of this.#bench.state.tabs) {
      if (tab.kind === "terminal" && !tab.ended && (await this.#isAtWork(tab.id))) return true;
    }
    return false;
  }

  async #isAtWork(tabId: string): Promise<boolean> {
    const terminal = this.get(tabId);
    return (await terminal.read()) !== undefined && (await terminal.isAtPrompt()) === false;
  }

  /** What waits in a terminal for something it does not show: where it asked, and the last lines there. */
  async asks(tabId: string): Promise<{ askedAt: number; lines: string } | undefined> {
    const terminal = this.get(tabId);
    const askedAt = await terminal.asksAt();
    if (askedAt === undefined) return undefined;
    const { lines } = plainText((await terminal.read()) ?? "");
    return { askedAt, lines: lines.filter(Boolean).slice(-LAST_LINES).join("\n").slice(-LONGEST_ASK) };
  }

  /** Types a secret for what asked at that place, unless that does not wait for it any more. */
  async enter(tabId: string, secret: string, askedAt: number): Promise<void> {
    mustFit(secret);
    if (!(await this.get(tabId).enter(secret, askedAt))) throw new Error("The terminal does not wait for it any more");
  }

  /** Takes a terminal away for good, unless something runs in it or its tab is closed. */
  async dropIdle(tabId: string): Promise<void> {
    if (!this.#bench.state.tabs.some(({ id }) => id === tabId) || (await this.#isAtWork(tabId))) return;
    this.#bench.drop(tabId);
    this.end(tabId);
  }

  /** Starts a command in the new tab of `add` at once, also while no page shows it. */
  async start(id: string): Promise<void> {
    const { watching, opened } = this.get(id).watch(0, { cols: 80, rows: 24 }, (output) =>
      watching.ack(readOutput(output).bytes.length),
    );
    try {
      await opened;
      // Else the first page that shows it does the rest.
      for (let ms = 0; ms < TYPED_MS && this.#first.has(id); ms += ASK_MS) await Bun.sleep(ASK_MS);
    } finally {
      watching.leave();
    }
  }

  /** Fails with the reason when a new terminal could not be given a secret. */
  async mustTakeSecrets(): Promise<void> {
    await this.#client.asksAt("");
  }

  /** Starts a command in a new tab, and types a secret as soon as that asks for one. The id of the tab. */
  async enterInto(command: string, secret: string, signal: AbortSignal): Promise<string> {
    mustFit(secret);
    const id = this.add(undefined, `${command}\r`);
    const terminal = this.get(id);
    const { watching, opened } = terminal.watch(0, { cols: 80, rows: 24 }, (output) =>
      watching.ack(readOutput(output).bytes.length),
    );
    try {
      await opened;
      while (!signal.aborted) {
        // What asks before the command is there is not the command.
        const askedAt = this.#first.has(id) ? undefined : await terminal.asksAt();
        if (askedAt !== undefined && (await terminal.enter(secret, askedAt))) return id;
        await Bun.sleep(ASK_MS);
      }
      throw new Error("The command did not ask for it, so it was not typed in");
    } finally {
      watching.leave();
      this.takeBack(id);
    }
  }

  #getMain({ id, onChange }: Main): ReturnType<TerminalClient["get"]> {
    return this.#typing(
      id,
      this.#client.get(id, this.#cwd, (ended) => {
        if (this.#mainEnded === ended) return;
        this.#mainEnded = ended;
        onChange({ id, ended });
      }),
    );
  }

  /** The terminal, with what is typed into it first. */
  #typing(id: string, terminal: ReturnType<TerminalClient["get"]>): ReturnType<TerminalClient["get"]> {
    return {
      ...terminal,
      watch: (after, grid, send) => {
        let quiet: Timer | undefined;
        const { watching, opened } = terminal.watch(after, grid, (output) => {
          send(output);
          const printed = readOutput(output);
          if (printed.bytes.length === 0) return;
          const holder = this.#heir ?? this;
          holder.#signIns.hear(id, printed);
          if (!holder.#first.has(id)) return;
          clearTimeout(quiet);
          quiet = setTimeout(() => {
            const waiting = (this.#heir ?? this).#first;
            const first = waiting.get(id);
            if (first === undefined) return;
            watching.type(new TextEncoder().encode(first));
            waiting.delete(id);
          }, PROMPT_MS);
        });
        const isMain = id === this.#main?.id;
        if (isMain) this.#mainShown.add(watching);
        const leave = () => {
          // The next page that shows it does it then.
          clearTimeout(quiet);
          this.#mainShown.delete(watching);
          watching.leave();
        };
        const type = (bytes: Uint8Array) => {
          watching.type(bytes);
          if (isMain && bytes.includes(RETURN.charCodeAt(0))) this.#main?.onReturn();
        };
        return { watching: { ...watching, type, leave }, opened };
      },
    };
  }

  /** The tab is gone for good, whatever was in it. */
  end(tabId: string): void {
    this.#signIns.forget(tabId);
    this.#defaults.delete(tabId);
    if (tabId.startsWith(PREFIX)) this.#client.end(tabId);
    else this.#client.onTitle(tabId, undefined);
  }

  endAll(): void {
    for (const id of this.ids) this.end(id);
  }

  #hearTitle(tabId: string): void {
    this.#client.onTitle(tabId, (title) => this.#titleTab(tabId, title));
  }

  #titleMain(raw: string): void {
    if (!this.#main?.onTitle || this.#first.has(this.#main.id)) return;
    this.#main.onTitle(raw ? this.#clean(raw) : "");
  }

  #titleTab(tabId: string, raw: string): void {
    if (this.#first.has(tabId)) return;
    const tab = this.#bench.all.find((one) => one.id === tabId && one.kind === "terminal");
    if (tab?.kind !== "terminal") return;
    const title = raw ? this.#clean(raw) : this.#fallbackTitle(tabId);
    if (!title || tab.title === title) return;
    this.#bench.change(tabId, (one) => (one.kind === "terminal" ? { ...one, title } : one), true);
  }

  #fallbackTitle(tabId: string): string {
    const others = this.#bench.all.flatMap((one) => (one.kind === "terminal" && one.id !== tabId ? [one.title] : []));
    const kept = this.#defaults.get(tabId);
    return kept && !others.includes(kept) ? kept : nextTitle(NAME, others);
  }

  #mark(tabId: string, ended: boolean): void {
    if (!this.#bench.all.some((tab) => tab.id === tabId && tab.kind === "terminal" && tab.ended !== ended)) return;
    this.#bench.change(tabId, (tab) => (tab.kind === "terminal" ? { ...tab, ended } : tab));
  }
}

function mustFit(secret: string): void {
  if (Buffer.byteLength(secret) > LONGEST_LINE) throw new Error("It is too long to be typed into a terminal");
}
