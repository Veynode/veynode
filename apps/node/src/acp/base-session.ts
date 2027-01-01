import type { ToolCallUpdate } from "@agentclientprotocol/sdk";
import {
  type Allowed,
  type Answer,
  type Appearance,
  type BenchTab,
  canRun,
  canSend,
  type ChosenIcon,
  type FileContent,
  type FileListing,
  type FoundFiles,
  isFullChat,
  type NamedAgent,
  type Params,
  type PermissionOption,
  type Session,
  type SessionEntry,
  type SessionEvent,
  type StoreApp,
  type WrittenFile,
} from "@veynode/protocol";
import { basename, dirname, resolve } from "node:path";

import { Bench } from "../bench";
import { readFromEnvFile } from "../bench/env-file";
import { isElsewhere } from "../bench/elsewhere";
import { isInside, readFile, readPart, realPath } from "../bench/file";
import { findFiles, listFiles, placesOf } from "../bench/files";
import type { Place } from "../bench/folder-watch";
import { Hidden } from "../bench/hidden";
import type { TerminalClient } from "../bench/terminal-client";
import { Terminals } from "../bench/terminals";
import type { WebPages } from "../bench/web/pages";
import { writeFile } from "../bench/write-file";
import type { Outcome, Work } from "../mcp/office";
import type { Files } from "../mcp/copy-tool";
import type { OtherComputer } from "../mcp/other-computer";
import type { AllRunning } from "../mcp/running-tools";
import type { House } from "../mcp/person-tools";
import type { McpEntry } from "../mcp/entry";
import type { Screens } from "../mcp/screens";
import type { McpServers } from "../mcp/servers";
import { Allowances } from "../mcp/allowances";
import { SessionApps } from "../mcp/session-apps";
import { plainPath } from "../programs";
import type { ConfigStore } from "../store/config";
import { type BackTo, CUT, lastPlaceOf, type SessionRecord, type SessionStore } from "../store/session-store";
import type { SuggestedApps } from "../store/suggested-apps";
import type { Awake } from "./awake";
import type { LocalServers } from "./local-servers";
import type { AgentKeeper } from "./agent-keeper";
import type { IdleAgents } from "./idle-agents";
import type { Letters } from "./letters";
import type { KnownAgents } from "./known-agents";
import { AtWork } from "./at-work";
import { Log } from "./log";
import { isNamed, isWhereItWorked, namedIn, whereIs } from "./named-files";
import { sent, wrote, showed } from "./outline";
import type { Scheduled } from "./scheduled";
import type { State } from "./session-state";

const PAGE = /\.html?$/i;
const SHOWN_BY_PAGE = /\.(css|avif|gif|ico|jpe?g|png|svg|webp)$/i;

/** What is known of a log that nobody asked for in this long is let go of. To read through one of 30 MB takes some 50 ms. */
const FORGET_MS = 30 * 60_000;
/** A terminal title that keeps changing (as with a spinner) is saved once it stays still for this long. */
const SETTLE_SAVE_MS = 3000;

/** Who hears what happens in a session. */
export type SessionListener = {
  onSession: (session: Session) => void;
  onState: (sessionId: string, state: Partial<State>) => void;
  onEvent: (sessionId: string, event: SessionEvent) => void;
  /** Its log is gone from this entry on. */
  onCut: (sessionId: string, seq: number) => void;
  /** The tab with this side chat cannot come back any more. */
  onSideGone: (sessionId: string) => void;
};

/** What every session has of the node. */
export type Around = {
  agents: KnownAgents;
  store: SessionStore;
  servers: McpServers;
  config: ConfigStore;
  /** All sessions, for the agent that tidies them up. */
  chats: House["chats"] & {
    begin: (agent: string, folder: string, text: string, how: Work & { by: string }) => string;
    models: (agent: string) => { id: string; name: string }[];
    /** How its work came out. Undefined while it goes on. */
    outcome: (id: string, most: number) => Outcome | undefined;
    /** Those that can be given work by name. */
    named: () => NamedAgent[];
  };
  /** What Veynode itself keeps and no log is to have, as it is now: an agent may print a file with it. */
  secrets: () => readonly string[];
  localServers: LocalServers;
  /** What runs beside all sessions, for the agent that looks after it. */
  running: AllRunning;
  /** The Apps of the Marketplace that this computer can run. */
  storeApps: () => Promise<StoreApp[]>;
  /** Which of them agents have named by themselves, or the person did not want. */
  suggested: SuggestedApps;
  letters: Letters;
  /** What agents do at set times. */
  scheduled: Pick<
    Scheduled,
    | "all"
    | "find"
    | "set"
    | "remove"
    | "pause"
    | "run"
    | "resultOf"
    | "allow"
    | "waitsFor"
    | "rests"
    | "gone"
    | "noteFor"
  >;
  /** Changes how the pages look that have this session open. How many there are. */
  appear: (sessionId: string, appearance: Appearance) => number;
  /** The log of another chat, for an agent whose person named it. */
  logOf: (id: string) => Iterable<SessionEvent>;
  /** Tells the copies of that agent's session: see `AgentSession.originMoved`. */
  originMoved: (agentSessionId: string, backTo?: () => BackTo | undefined) => void;
  terminals: TerminalClient;
  screens: Screens;
  /** The person's other computers, as they are now. */
  others: () => OtherComputer[];
  /** What agents have copied to this computer. `device`: its id, by which another one gets files from it. */
  copies: { own: Files; device: () => string | undefined };
  web: WebPages;
  /** Whether this address of this computer is one of Veynode's own. */
  isVeynode: (url: string) => boolean;
  /** The person does something by hand in this tab now, for the agent of any session. */
  isTaken: (tabId: string) => boolean;
  entry: McpEntry;
  awake: Awake;
  idle: IdleAgents;
  /** Runs the agents beside the node. Without one they end with it. */
  keeper: AgentKeeper | undefined;
  listener: SessionListener;
};

export const isBusy = ({ status, takeover }: Session): boolean => status !== "idle" || takeover !== undefined;

/** Of a text that goes on. */
const isPiece = (entry: SessionEntry): boolean =>
  entry.type === "update" && /^agent_(message|thought)_chunk$/.test(entry.update.sessionUpdate);

/** What a session has whether an agent works in it or it is a terminal: its line in the list, its log and its bench. */
export abstract class BaseSession {
  protected readonly store: SessionStore;
  protected readonly servers: McpServers;
  protected readonly listener: SessionListener;
  protected readonly record: SessionRecord;
  readonly bench: Bench;
  readonly terminals: Terminals;
  readonly apps: SessionApps;
  /** What the person allows here until they take it back. */
  protected readonly allowances: Allowances;
  /** What its agent uses now. */
  protected readonly atWork: AtWork;
  #hidden: Hidden | undefined;
  readonly #secrets: Around["secrets"];
  readonly #others: Around["others"];
  /** The node is done with it: what still happens in it goes nowhere. */
  protected over = false;
  #events: Log | undefined;
  /** Files outside its folder that its agent wrote, linked to or named, of those a page has asked for. */
  readonly #given = new Set<string>();
  #forget: Timer | undefined;
  #saving: Timer | undefined;

  /** `main`: the terminal it is, what is typed into that first, and what hears its title and Return key. */
  constructor(
    { store, servers, others, config, terminals, web, secrets, listener }: Around,
    record: SessionRecord,
    main?: { id: string; first: string | undefined; onTitle?: (title: string) => void; onReturn: () => void },
  ) {
    this.store = store;
    this.servers = servers;
    this.listener = listener;
    this.record = record;
    this.#secrets = secrets;
    this.#others = others;
    const { id, cwd, noFolder } = record.session;
    // Archived when that did not close its tabs yet.
    if (record.session.archivedAt !== undefined && !record.putAway) {
      record.putAway = (record.bench ?? []).filter(canRun);
      record.bench = (record.bench ?? []).filter((tab) => !canRun(tab));
    }
    const tabs = (record.bench ?? [])
      // What it had begun has ended with the node before.
      .filter((tab) => tab.kind !== "web" || !tab.signIn)
      // As Git's tab was kept before it was an App.
      .map((tab): BenchTab => ((tab.kind as string) === "changes" ? { id: "git", kind: "own", app: "git" } : tab))
      .filter((tab) => tab.kind !== "own" || config.get()[tab.app])
      // Whoever runs it says so if its shell does not start.
      .map((tab) => (tab.kind === "terminal" ? { ...tab, ended: false } : tab));
    this.bench = new Bench(
      tabs,
      (now, quiet) => {
        this.apps.keep(now);
        this.#keepBench(now, quiet);
      },
      (tab) => {
        if (tab.kind === "chat") listener.onSideGone(tab.sessionId);
        else if (tab.kind === "web") web.gone(tab.id);
        else if (tab.kind === "far_terminal") this.#endFar(tab);
        else this.terminals.end(tab.id);
      },
    );
    this.atWork = new AtWork(this.bench, (atWork) => this.over || listener.onState(id, { atWork }));
    this.terminals = new Terminals(
      cwd,
      this.bench,
      terminals,
      main && { ...main, onChange: (terminal) => this.over || listener.onState(id, { terminal }) },
      (text) => this.hidden.clean(text),
    );
    const kept = {
      events: (...types: SessionEvent["type"][]) => this.events.only(types),
      log: (entry: SessionEntry) => this.log(entry),
    };
    // A side chat has no Details to take it back in: there it ends with the node or with the tab.
    const isSide = !isFullChat(record.session);
    this.allowances = new Allowances(() => this.tellAllowed(), isSide ? undefined : kept);
    this.apps = new SessionApps(servers, {
      id,
      others,
      allowances: this.allowances,
      where: { folder: cwd, alone: noFolder === true },
      fileAt: async (path) => {
        const at = resolve(cwd, path);
        if (!(await this.mayRead(at))) throw new Error("This file is outside the chat's folder");
        return realPath(at);
      },
      mayWrite: (path) => this.#mayWrite(path),
      letRead: (path) => void this.#given.add(path),
      ...kept,
      ask: (toolCall, options, signal) => this.askForApp(toolCall, options, signal),
      keepView: (view) => {
        // It would make the folder of a chat again that was deleted.
        if (this.over) throw new Error("This chat does not exist any more");
        return store.keepView(id, view);
      },
      readView: (view) => store.readView(id, view),
      readState: (appId) => store.readAppState(id, appId),
      keepState: (appId, state) => {
        if (this.over) throw new Error("This chat does not exist any more");
        store.keepAppState(id, appId, state);
      },
      onNotes: (notes) => this.over || listener.onState(id, { notes }),
      onComing: (appsComing) => this.over || listener.onState(id, { appsComing }),
      onUse: (appId, isOne) =>
        this.atWork.uses({ id: `app-${appId}`, kind: "app", appId, ...this.apps.tab(appId) }, isOne),
      name: record.isSidebar ? "Tabs" : "this chat",
    });
    this.apps.keep(tabs);
  }

  abstract get state(): State;

  /** All that the person can take back. Not in `state`: its log may have to be read for it. */
  get allowed(): Allowed[] {
    return this.allowances.all.filter((one) => this.apps.isThere(one));
  }

  disallow(id: string): void {
    this.allowances.takeBack(id);
  }

  tellAllowed(): void {
    if (!this.over) this.listener.onState(this.session.id, { allowed: this.allowed });
  }

  /** The MCP servers are others now. */
  serversChanged(): void {
    if (this.allowances.isKnown && this.allowances.all.some(({ about }) => about === "app")) this.tellAllowed();
  }

  /** Asks the person: the option they chose, or undefined when nobody answered until `signal`. */
  protected abstract askForApp(
    toolCall: ToolCallUpdate,
    options: PermissionOption[],
    signal: AbortSignal,
  ): Promise<string | undefined>;

  /** Something in it waits for the person's answer. */
  get isAsking(): boolean {
    return this.session.status === "waiting";
  }

  answer(_requestId: string, _answer: Answer): void {
    throw new Error("This question is no longer open");
  }

  get session(): Session {
    return this.record.session;
  }

  /** The repository folder it last worked in. */
  get worksIn(): string | undefined {
    return this.record.worksIn;
  }

  /** Nothing was said yet: it is not kept, and not in any list. */
  get draft(): boolean {
    return false;
  }

  /** Its log. Entries are numbered from 1 without gaps, but a line may have been lost to a crash. */
  get events(): Log {
    this.#forget ??= setTimeout(() => {
      this.#forget = undefined;
      // A draft's is nowhere else.
      if (this.#events?.isWritten) this.#events = undefined;
    }, FORGET_MS).unref();
    this.#forget.refresh();
    // Another one may have been put in its place.
    if (this.#events?.isCurrent) return this.#events;
    return (this.#events = new Log(this.store.logOf(this.session.id)));
  }

  /** The same for a page. All of it is on the disk: the page would be ahead of the log if the node broke down. */
  get written(): Log {
    if (!this.draft) this.write();
    return this.events;
  }

  rename(title: string): void {
    this.record.renamed = true;
    this.record.defaultTitle = undefined;
    this.setSession({ title });
  }

  /** Puts it away with its tabs, or takes it back. `isAtWork`: whether that side chat still does something. */
  archive(archived: boolean, at = Date.now(), isAtWork: (sideChat: string) => boolean = () => false): void {
    if (this.draft || this.session.parentSessionId !== undefined)
      throw new Error("Only a chat of the list can be archived");
    if (archived && isBusy(this.session)) throw new Error("This chat is still working or waits for you");
    if (archived === (this.session.archivedAt !== undefined)) return;
    this.setSession({ archivedAt: archived ? at : undefined, unseen: undefined });
    if (archived) this.#putTabsAway(isAtWork);
  }

  /** Nothing goes on in what is archived. The tabs that only show what is there stay. */
  #putTabsAway(isAtWork: (sideChat: string) => boolean): void {
    const away = this.bench.state.tabs.filter(
      (tab) => canRun(tab) && !(tab.kind === "chat" && isAtWork(tab.sessionId)),
    );
    this.record.putAway = away;
    this.record.runsOn = undefined;
    // A side chat whose tab is closed is deleted a minute later: it is only taken off.
    for (const tab of away) if (tab.kind === "chat") this.bench.drop(tab.id);
    this.bench.close(away.map(({ id }) => id));
    this.save();
  }

  /** What its agent runs there goes on when that computer cannot be reached: then the person ends it there. */
  #endFar({ device, terminal, chat }: Extract<BenchTab, { kind: "far_terminal" }>): void {
    const there = this.#others().find(({ id }) => id === device);
    there?.commands.end(chat ?? this.session.id, terminal);
  }

  /** It is deleted, and all that runs in its tabs ends. */
  endTabs(): void {
    this.terminals.endAll();
    for (const tab of this.bench.all) if (tab.kind === "far_terminal") this.#endFar(tab);
  }

  #bringTabsBack(): void {
    const away = this.record.putAway ?? [];
    this.record.putAway = undefined;
    const kept = new Set(this.bench.all.map(({ id }) => id));
    for (const tab of away) {
      if (kept.has(tab.id)) this.bench.reopen(tab.id);
      // The shell of a terminal has ended by now, with all that was in it.
      else if (tab.kind !== "terminal" && tab.kind !== "far_terminal") this.bench.open(tab);
    }
    this.save();
  }

  /** Whether it has the tab of this side chat, or gets it back once it is not archived any more. */
  hasSideChat(id: string): boolean {
    return [...this.bench.all, ...(this.record.putAway ?? [])].some(
      (tab) => tab.kind === "chat" && tab.sessionId === id,
    );
  }

  /** Keeps it at the top of the list, or no longer. */
  pin(pinned: boolean): void {
    if (this.draft || this.session.parentSessionId !== undefined)
      throw new Error("Only a chat of the list can be pinned");
    if (pinned !== (this.session.pinnedAt !== undefined))
      this.setSession({ pinnedAt: pinned ? Date.now() : undefined });
  }

  /** Whether the person has yet to look at what came of it. */
  setUnseen(unseen: boolean): void {
    if (unseen !== (this.session.unseen === true)) this.setSession({ unseen: unseen || undefined });
  }

  setIcon(icon: ChosenIcon | null): void {
    this.setSession({ icon: icon ?? undefined });
  }

  /** The tab with a file: each has one. `isChosen`: the person found it on the disk, so it is read wherever it is. */
  openFile(path: string, instead?: string, isChosen = false, isPreview = false): string {
    const at = plainPath(resolve(this.session.cwd, path));
    return this.bench.openFile(at, { isBrought: isChosen, isPreview }, instead);
  }

  /** What is in a file, if it may be read here. */
  async readFile({ path, known, within }: Omit<Params<"file/read">, "sessionId">): Promise<FileContent | null> {
    const at = resolve(this.session.cwd, path);
    if (within && isElsewhere(at)) throw new Error("This is on another computer");
    if (!(await this.mayRead(at))) throw new Error("This file is outside the chat's folder");
    const found = await readFile(at, known, within);
    if (!found || !("edit" in found) || (await this.#mayWrite(at))) return found;
    const { edit: _, ...shown } = found;
    return shown;
  }

  /** Changes a file for the person, unless somebody else has done so since they read that `version`. */
  async writeFile({ path, text, version }: Omit<Params<"file/write">, "sessionId">): Promise<WrittenFile> {
    const at = resolve(this.session.cwd, path);
    if (!(await this.#mayWrite(at))) throw new Error("This file is outside the chat's folder");
    return writeFile(at, text, version);
  }

  /** Where that file changes. A link and what it leads to may be in two folders. */
  async whereFile(path: string): Promise<Place> {
    const at = resolve(this.session.cwd, path);
    const ways = [at, await realPath(at)];
    return { folders: [...new Set(ways.map((way) => dirname(way)))], names: ways.map((way) => basename(way)) };
  }

  async readPart({
    path,
    version,
    from,
    grown,
  }: Omit<Params<"file/part">, "sessionId" | "channel">): Promise<Uint8Array> {
    const at = resolve(this.session.cwd, path);
    if (!(await this.mayRead(at))) throw new Error("This file is outside the chat's folder");
    return readPart(at, version, from, grown);
  }

  /**
   * One in its folder, or one elsewhere that its agent wrote, showed, linked to or named (`filesIn`), that the person sent, or that was brought
   * here, and what a page that was brought here shows. No other is read for a page.
   */
  async mayRead(path: string): Promise<boolean> {
    const { cwd } = this.session;
    if ((await isInside(path, cwd)) || this.#given.has(path) || this.isBrought(path)) return true;
    // Not kept among the given ones: it goes when the tab of the page does.
    if (await this.isShownByBrought(path)) return true;
    const { events, state } = this;
    const waiting = [...state.queue, ...(state.later ?? [])];
    if (!sent(events, waiting, path) && !wrote(events, cwd, path) && !showed(events, path)) {
      const names = namedIn(events);
      if (!isNamed(names, cwd, path) && !isWhereItWorked(events, names, cwd, path)) return false;
    }
    this.#given.add(path);
    return true;
  }

  /** Fewer than are read: one in its folders, wherever a link on the way leads, or one that its agent wrote. */
  async #mayWrite(path: string): Promise<boolean> {
    const { cwd, folders = [] } = this.session;
    for (const folder of [cwd, ...folders]) if (await isInside(path, folder)) return true;
    return wrote(this.events, cwd, path);
  }

  /** It was read in another session, and its tab came from there. */
  protected isBrought(path: string): boolean {
    return this.bench.all.some((tab) => tab.kind === "file" && tab.brought === true && tab.path === path);
  }

  /**
   * A style sheet or a picture in the folder of an HTML file that was brought here, or below it: its preview shows them.
   * A link there that leads elsewhere, or to another kind of file, is not one.
   */
  protected async isShownByBrought(path: string): Promise<boolean> {
    const pages = this.bench.all.flatMap((tab) =>
      tab.kind === "file" && tab.brought === true && PAGE.test(tab.path) ? [tab.path] : [],
    );
    if (pages.length === 0 || !SHOWN_BY_PAGE.test(path) || !SHOWN_BY_PAGE.test(await realPath(path))) return false;
    for (const page of pages) if (await isInside(path, dirname(page))) return true;
    return false;
  }

  /** Takes a tab of another session, with what runs in it. */
  async takeTab(from: BaseSession, tabId: string): Promise<string> {
    const find = () => from.bench.state.tabs.find(({ id }) => id === tabId);
    const asked = find();
    if (asked?.kind === "file" && !(await from.mayRead(asked.path)))
      throw new Error("This file is outside the chat's folder");
    const tab = find();
    if (!tab) throw new Error("This tab was closed");
    if (!canSend(tab)) throw new Error("This tab belongs to its chat");
    // It is here before it is gone there: a tab that is in no session is not found again.
    if (tab.kind === "terminal") this.terminals.take(tab, from.terminals);
    else {
      if (tab.kind === "app") this.apps.take(tab.appId, from.apps);
      this.bench.take(tab.kind === "file" ? { ...tab, brought: true } : tab);
    }
    from.bench.drop(tabId);
    return tabId;
  }

  /** Looks at what is in some folders of its folder. */
  listFiles(folders: string[], known?: string): () => Promise<FileListing | null> {
    return listFiles(this.session.cwd, folders, known);
  }

  /** Where that changes. */
  async whereListed(folders: string[]): Promise<Place> {
    return { folders: await placesOf(this.session.cwd, folders) };
  }

  /** Where a file is that its agent named: see `whereIs`. */
  async whereIs(path: string): Promise<string | null> {
    return (await whereIs(this.events, this.session.cwd, path)) ?? null;
  }

  findFiles(text: string): Promise<FoundFiles> {
    return findFiles(this.session.cwd, text);
  }

  /** Ends, and leaves all that it has to a session with the same id. What still could come back of its tabs does not. */
  handOver(): SessionRecord {
    this.bench.dropClosed();
    this.end();
    return this.record;
  }

  /** For good, as far as this node goes. */
  end(): void {
    this.over = true;
    clearTimeout(this.#forget);
    // What could not be written, or waited for a title to settle, is written now.
    if (!this.draft) this.write();
    else {
      clearTimeout(this.#saving);
      this.#saving = undefined;
    }
    this.bench.end();
  }

  /**
   * What the person gave for a place and nobody else is to see, and what Veynode itself keeps. Of what was
   * given before the node was started it knows what is in a file, before anything is told or written.
   */
  get hidden(): Hidden {
    if (!this.#hidden) {
      this.#hidden = new Hidden();
      for (const { path, name } of this.record.secrets ?? []) {
        const secret = readFromEnvFile(this.session.cwd, path, name);
        if (secret) this.#hidden.add(secret);
      }
    }
    this.#hidden.know(this.#secrets());
    return this.#hidden;
  }

  protected log(entry: SessionEntry): void {
    if (this.over) return;
    const { events } = this;
    const event: SessionEvent = { seq: events.seq + 1, at: Date.now(), ...entry };
    events.add(event);
    // A draft is not on disk: its first prompt brings what came before it.
    if (!this.draft) {
      if (isPiece(entry) && this.store.isSaved(this.session.id)) events.writeSoon();
      else this.write();
    }
    this.listener.onEvent(this.session.id, event);
  }

  /** Lets go of the entry there and all after it, with the tabs of the Apps that came with them. */
  protected cut(at: number): void {
    const { events } = this;
    const apps = [...events.only(["app"], at)].flatMap((event) => (event.type === "app" ? [event.app.id] : []));
    const { seq } = events.at(at)!;
    // Its log is not the one any more that they have.
    if (this.record.twins) {
      this.record.twins = Object.fromEntries(Object.entries(this.record.twins).filter(([, twin]) => twin.seq < seq));
      this.setSession({ wasOn: lastPlaceOf(this.record.twins) });
    }
    // Nor the one that another computer may have been given, which has not said so yet.
    const { leaving } = this.record;
    if (leaving && leaving.seq >= seq) this.record.leaving = { ...leaving, seq: CUT };
    this.allowances.over(() => {
      events.cut(at);
      this.#events = undefined;
      for (const tab of this.bench.state.tabs)
        if (tab.kind === "app" && apps.includes(tab.appId)) this.bench.drop(tab.id);
      this.listener.onCut(this.session.id, seq);
    });
  }

  /** Writes the log, after the record: without that nobody would find it. */
  write(): void {
    if (this.#saving || !this.store.isSaved(this.session.id)) this.save();
    else this.#events?.write();
  }

  /** Writes the record, and what the disk did not take of the log before. */
  protected save(): void {
    clearTimeout(this.#saving);
    this.#saving = undefined;
    if (this.store.save(this.record)) this.#events?.write();
  }

  /** Writes the record once a changing title has settled, or when the session ends. */
  protected saveSoon(): void {
    clearTimeout(this.#saving);
    this.#saving = setTimeout(() => this.over || this.save(), SETTLE_SAVE_MS).unref();
  }

  protected setSession(change: Partial<Session>, { deferSave = false } = {}): void {
    const next = { ...this.session, ...change };
    const works = next.status !== "idle" || next.background;
    this.record.session = { ...next, busySince: works ? (next.busySince ?? Date.now()) : undefined };
    // Nobody would see there what it does, or that it waits.
    if (isBusy(this.session)) this.record.session.archivedAt = undefined;
    if (this.draft || this.over) return;
    if (deferSave) this.saveSoon();
    else this.save();
    this.listener.onSession(this.session);
    if (this.session.archivedAt === undefined && this.record.putAway) this.#bringTabsBack();
  }

  /** Other tabs are there now, or in another order. */
  protected tabsChanged(_tabs: BenchTab[]): void {}

  #keepBench(tabs: BenchTab[], deferSave = false): void {
    if (this.over) return;
    this.record.bench = tabs;
    this.tabsChanged(tabs);
    if (!this.draft) {
      if (deferSave) this.saveSoon();
      else this.save();
    }
    this.listener.onState(this.session.id, { bench: this.bench.state });
  }
}
