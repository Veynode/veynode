import {
  type BenchTab,
  canRun,
  canSend,
  chatTabId,
  type Interrupted,
  isFullChat,
  type NamedAgent,
  type Params,
  type PastSession,
  type PromptContent,
  type ScheduledTask,
  type Session,
  type SessionEvent,
  type SessionState,
  type Setup,
  type SignInPage,
} from "@veynode/protocol";
import { statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, sep } from "node:path";
import { pathToFileURL } from "node:url";

import { nextTitle } from "../bench/terminals";
import { wslLine } from "../bench/wsl";
import { TABS_PAGE } from "../mcp/running-tools";
import type { AppPageOpen } from "../mcp/open-apps";
import { plainPath } from "../programs";
import type { SessionRecord, SessionStore } from "../store/session-store";
import { type BranchChat, familyOf } from "./branch";
import { type AgentProgram, isInTerminal, lineOf, signInLineOf, updateAgent } from "./agents";
import { LocalServers } from "./local-servers";
import { type Around, type BaseSession, isBusy, type SessionListener } from "./base-session";
import { Global } from "./global";
import type { Told } from "./history";
import type { KnownAgents } from "./known-agents";
import { Letters } from "./letters";
import { AgentSession, LONGEST_REPORT, type Offer, type Start } from "./session";
import type { Work } from "../mcp/office";
import { ChatsForOthers } from "./chats-for-others";
import { signInItself } from "./own-sign-in";
import { QuietSession } from "./quiet-session";
import { searchChats } from "./search";
import { isOurs, modelsIn, onlyReading, readsNever, type Setting } from "./session-state";
import { TabsSession } from "./tabs-session";
import { TerminalSession } from "./terminal-session";

/** `onRemoved`: also for the side chats that went with a session, or with their tab. */
type Listener = Omit<SessionListener, "onSideGone"> & { onRemoved: (sessionId: string) => void };

/** So many chats a page shows with what was said in them, and so long apart their logs are read, which may be long. */
const SHOWN = 8;
const APART_MS = 250;
/** How often it looks which chats have rested so long that the tabs of their agents go. */
const TIDY_MS = 60 * 60_000;

/** It takes a tenth of a second, unless something hangs. */
const HOLDING_MS = 5000;

const BEGAN = "It began this chat";

/** An agent with more models than this has none that can be named. */
const MOST_NAMED = 30;

/** So many prompts come back with the arrows, from this chat and so many others. */
const MOST_RECALLED = 100;
const MOST_RECALLED_CHATS = 5;

/** What Global can open by itself. An App only by its entry: the others are of a conversation. */
const ALONE: ReadonlySet<Params<"bench/open">["kind"]> = new Set(["entry", "web", "terminal", "desktop", "disk"]);

/**
 * A chat as the node finds it when it starts. What it did in the background ended with the node, and one from before the
 * end was kept was done when it last changed.
 */
function asLeft({ background, ...session }: Session): Session {
  const { status, busySince, createdAt, updatedAt, endedAt } = session;
  const since = status === "idle" ? undefined : busySince;
  return {
    ...session,
    busySince: since,
    endedAt: background ? updatedAt : (endedAt ?? Math.max(createdAt, updatedAt)),
  };
}

/** All sessions of this computer. */
export class Sessions {
  readonly #agents: KnownAgents;
  readonly #store: SessionStore;
  /** For agents on the person's other computers. */
  readonly forOthers: ChatsForOthers;
  readonly #around: Around;
  readonly #listener: SessionListener;
  /** What the agents still have of chats that were deleted here. */
  readonly #deleted: Set<string>;
  readonly #onRemoved: Listener["onRemoved"];
  readonly #sessions = new Map<string, AgentSession | QuietSession>();
  readonly global: Global;
  /** By agent. */
  readonly #offers = new Map<string, Offer>();
  readonly #tidying: Timer;
  readonly #localServers = new LocalServers();

  constructor(
    around: Omit<Around, "listener" | "localServers" | "chats" | "running" | "logOf" | "originMoved" | "letters">,
    { onRemoved, ...listener }: Listener,
  ) {
    const { agents, store, servers, terminals } = around;
    this.#agents = agents;
    this.#store = store;
    this.#deleted = store.deleted();
    this.#onRemoved = onRemoved;
    this.#listener = {
      ...listener,
      onSession: (session) => {
        listener.onSession(session);
        this.#nameTab(session);
        this.#showAtWork(session);
      },
      onState: (id, state) => {
        listener.onState(id, state);
        if (state.bench) this.#keepAppsOf(id, state.bench.tabs);
      },
      onSideGone: (id) => {
        const session = this.#sessions.get(id)?.session;
        if (session && !this.#staysClosed(session)) this.remove(id);
      },
    };
    const agentsOf = () => this.#agentSessions();
    const letters = new Letters(
      (id) => agentsOf().find(({ session }) => session.id === id),
      agentsOf,
      (agent) => agents.find(agent)?.name ?? agent,
    );
    const begin = (
      agent: string,
      folder: string | undefined,
      text: string,
      { title, by, letter, reports, model, changes }: Work & { by: string; letter: string },
    ) => {
      const { id } = this.create(agent, folder, [], { startedBy: by }, { model, changes });
      try {
        const chat = this.withAgent(id);
        chat.receive([text, letter], reports ? by : undefined);
        chat.rename(title);
      } catch (error) {
        this.dropDraft(id);
        throw error;
      }
      return id;
    };
    this.forOthers = new ChatsForOthers({
      begin,
      models: (agent) => this.#modelsOf(agent),
      find: (id) => {
        const chat = agentsOf().find(({ session, draft }) => session.id === id && !draft);
        return chat && { chat, outcome: () => chat.outcome(LONGEST_REPORT) };
      },
      isHere: (id) => this.find(id) !== undefined,
      isOpen: () => around.config.get().remoteCommands,
    });
    this.#around = {
      ...around,
      listener: this.#listener,
      localServers: this.#localServers,
      chats: {
        list: () => this.list(),
        archive: (id, archived) => this.archive(id, archived),
        rename: (id, title) => this.get(id).rename(title),
        remove: (id) => this.remove(id),
        pin: (id, pinned) => this.get(id).pin(pinned),
        models: (agent) => this.#modelsOf(agent),
        outcome: (id, most) => this.withAgent(id).outcome(most),
        named: () => this.namedAgents(),
        begin: (agent, folder, text, { by, ...work }) => {
          const id = begin(agent, folder, text, { ...work, by, letter: letters.letter("began", by, BEGAN) });
          letters.link(by, id);
          return id;
        },
      },
      running: {
        all: () =>
          [this.global, ...this.#sessions.values()]
            .filter(({ draft }) => !draft)
            .map((one) => ({
              chat: one === this.global ? TABS_PAGE : one.session.id,
              title: one.session.title,
              tasks: one.state.tasks,
              tabs: one.bench.state.tabs.filter((tab) => canRun(tab) || canSend(tab)),
            })),
        stopTask: (chat, task) => this.withAgent(this.#placeOf(chat)).stopTask(task),
        close: (chat, tabs) => this.get(this.#placeOf(chat)).bench.close(tabs),
        send: (chat, tab, to) => this.sendTab(this.#placeOf(chat), tab, this.#placeOf(to)),
      },
      logOf: (id) => this.withAgent(id).events.entries(0),
      originMoved: (from, backTo) => agentsOf().forEach((one) => one.originMoved(from, backTo)),
      letters,
    };
    servers.onChange((which) => {
      if (which === "servers") this.serversChanged();
      for (const session of this.#agentSessions()) session.lookAtSignIn();
    });
    agents.onChange((stale) => {
      if (stale === undefined) return;
      const isHere = agents.find(stale)?.installed?.() !== false;
      if (isHere) this.#begunAnew(stale);
      else for (const one of agentsOf()) if (one.session.agent === stale) one.agentChanged();
    });
    const records = store.all();
    this.global = new Global(this.#around, records.find(({ isSidebar }) => isSidebar) ?? this.#newGlobal());
    for (const record of records) {
      if (record.isSidebar) continue;
      const { id, agent } = record.session;
      const program = agent === undefined ? undefined : agents.find(agent);
      try {
        if (program) {
          const { background } = record.session;
          this.#add(program, { ...record, session: asLeft(record.session) }, undefined, background);
        } else if (agent === undefined) {
          const Quiet = record.session.onlyTabs ? TabsSession : TerminalSession;
          this.#sessions.set(id, new Quiet(this.#around, record));
        }
      } catch (error) {
        console.warn(`Session ${id} is left out:`, error);
      }
    }
    const all = store.ids();
    for (const [id, { session }] of this.#sessions) {
      const { parentSessionId: parent } = session;
      if (parent === undefined) continue;
      // Left out with the one it belongs to: a damaged file, or an agent this version does not know.
      if (!this.#sessions.has(parent) && all.includes(parent)) this.#sessions.delete(id);
      // The node stopped before the tab it was in was gone for good.
      else if (!this.#staysClosed(session) && !this.#hasTab(session)) this.remove(id);
    }
    for (const [id, { bench }] of this.#sessions) this.#keepAppsOf(id, bench.state.tabs);
    // The shells of one that was left out are not known here.
    if (store.ids().every((id) => this.find(id)))
      void terminals.keep([this.global, ...this.#sessions.values()].flatMap((session) => session.terminals.ids));
    this.#tidying = setInterval(() => agentsOf().forEach((one) => one.tidyTabs()), TIDY_MS).unref();
    // The node stopped while they worked for another.
    setTimeout(() => agentsOf().forEach((one) => (one.reportBack(), one.hearFromAfar())), APART_MS).unref();
    // Those from before a chat said what was said in it last.
    const silent = [...this.#sessions.values()]
      .filter((one) => one instanceof AgentSession)
      .sort((a, b) => b.session.updatedAt - a.session.updatedAt)
      .slice(0, SHOWN)
      .filter(({ session }) => session.said === undefined);
    for (const [i, session] of silent.entries()) setTimeout(() => session.tellWords(), (i + 1) * APART_MS).unref();
  }

  /** The id of what an agent calls by it. */
  #placeOf(chat: string): string {
    return chat === TABS_PAGE ? this.global.session.id : chat;
  }

  #newGlobal(): SessionRecord {
    const now = Date.now();
    const id = crypto.randomUUID();
    const record: SessionRecord = {
      session: {
        id,
        cwd: plainPath(homedir()),
        noFolder: true,
        title: "",
        status: "idle",
        createdAt: now,
        updatedAt: now,
      },
      agentSessionId: null,
      state: { config: [], commands: [], usage: null },
      isSidebar: true,
    };
    this.#store.save(record);
    return record;
  }

  #add(
    program: AgentProgram,
    record: SessionRecord,
    draft?: { wanted: Setting[]; start?: Start | undefined },
    wasBeside = false,
  ): AgentSession {
    const { id, parentSessionId, full } = record.session;
    const session = new AgentSession(program, this.#around, record, this.#offerOf(program.id), {
      ...(draft && { draft }),
      wasBeside,
      ...(parentSessionId !== undefined && full && { host: () => this.find(parentSessionId) }),
      ...(parentSessionId !== undefined &&
        !full && {
          parent: {
            idIn: () => this.withAgent(parentSessionId).idIn(program.id),
            missed: () => this.withAgent(parentSessionId).missedBy(program.id),
            files: this.#store.filesOf(parentSessionId),
            beside: () => this.find(parentSessionId),
          },
        }),
    });
    this.#sessions.set(id, session);
    return session;
  }

  /** Whether a web page still has its tab, or can get it back. */
  /** `of`: only beside this session. */
  hasWebTab(tabId: string, of?: string): boolean {
    return [this.global, ...this.#sessions.values()].some(
      ({ session, bench }) => (of === undefined || session.id === of) && bench.all.some(({ id }) => id === tabId),
    );
  }

  /** The browser of the person's own that a tab is to be in, whichever shows the others. */
  engineOfTab(tabId: string): string | undefined {
    for (const { bench } of [this.global, ...this.#sessions.values()]) {
      const tab = bench.all.find(({ id }) => id === tabId);
      if (tab?.kind === "web" && tab.engine !== undefined) return tab.engine;
    }
    return undefined;
  }

  /** Whether a side chat still has its tab. */
  #hasTab({ id, parentSessionId = "" }: Session): boolean {
    return this.#sessions.get(parentSessionId)?.hasSideChat(id) ?? false;
  }

  /** A whole chat is there without its tab too, once something was said in it. */
  #staysClosed({ full, title }: Session): boolean {
    return full === true && title !== "";
  }

  /** One that waits for the person has its tab again, in a session that is in the list: nobody would see it otherwise. */
  #showAtWork(session: Session): void {
    const { id, title, full, parentSessionId = "", status, takeover } = session;
    if (!full || !(isBusy(session) || takeover)) return;
    const host = this.#sessions.get(parentSessionId);
    if (host?.session.archivedAt !== undefined) this.archive(parentSessionId, false);
    if (
      (status === "waiting" || takeover) &&
      host &&
      !host.bench.state.tabs.some((tab) => tab.kind === "chat" && tab.sessionId === id)
    )
      host.bench.open(chatTab(id, title));
  }

  /** The Apps of its other chats have their tabs there, and end with them. */
  #keepAppsOf(host: string, tabs: BenchTab[]): void {
    for (const { session, apps } of this.#sessions.values())
      if (session.full && session.parentSessionId === host) apps.keep(tabs, host);
  }

  /** The tab of a side chat has its title, once it has one. A session of tabs is called by its first chat. */
  #nameTab({ id, title, parentSessionId }: Session): void {
    const host = parentSessionId === undefined ? undefined : this.#sessions.get(parentSessionId);
    if (host instanceof TabsSession && title) host.nameAfter(id, title);
    const bench = host?.bench;
    const tab = bench?.all.find((one) => one.kind === "chat" && one.sessionId === id);
    if (bench && tab?.kind === "chat" && title && tab.title !== title)
      bench.change(tab.id, (now) => ({ ...now, title }));
  }

  #offerOf(agent: string): Offer {
    const offer = this.#offers.get(agent) ?? {};
    this.#offers.set(agent, offer);
    return offer;
  }

  /** What an agent offered last, here or in any chat. None are known before its first one. */
  #modelsOf(agent: string): { id: string; name: string }[] {
    const inChat = this.#agentSessions()
      .filter(({ session }) => session.agent === agent)
      .toSorted((a, b) => b.session.updatedAt - a.session.updatedAt)
      .find(({ state }) => modelsIn(state.config).length > 0);
    return modelsIn([this.#offerOf(agent).models ?? inChat?.state.config ?? []].flat());
  }

  /** Those that are installed. OpenCode, say, has hundreds of models: nobody finds anything among them. */
  namedAgents(): NamedAgent[] {
    return this.#agents.installed().map(({ id, name }) => {
      const models = this.#modelsOf(id).filter((model) => model.id !== "default");
      return { id, name, models: models.length > MOST_NAMED ? [] : models };
    });
  }

  /** The same for a page, with those that nobody is signed in to. */
  async namedForPage(): Promise<NamedAgent[]> {
    return await Promise.all(
      this.namedAgents().map(async (one) =>
        (await this.#agents.isSignedOut(one.id)) ? { ...one, signedOut: true as const } : one,
      ),
    );
  }

  /** Puts a chat away with those that it began and that rest, or takes them back together. */
  archive(id: string, archived: boolean, at = Date.now()): void {
    const chat = this.withAgent(id);
    const { archivedAt } = chat.session;
    if (archived && this.hasBusyChat(id)) throw new Error("Another chat in it is still working or waits for you");
    chat.archive(archived, at, (side) => {
      const session = this.find(side)?.session;
      return session !== undefined && (isBusy(session) || session.background === true);
    });
    if (archived) for (const side of this.#agentSessions()) if (side.session.parentSessionId === id) side.restNow();
    for (const { session, draft } of this.#agentSessions()) {
      if (session.startedBy !== id || draft) continue;
      const goesAlong = archived
        ? session.archivedAt === undefined && !isBusy(session) && !this.hasBusyChat(session.id)
        : archivedAt !== undefined && session.archivedAt === archivedAt;
      if (goesAlong) this.archive(session.id, archived, at);
    }
  }

  /** Whether one of its other chats works, or waits for the person. */
  hasBusyChat(id: string): boolean {
    return this.#agentSessions().some(
      ({ session }) => session.full && session.parentSessionId === id && isBusy(session),
    );
  }

  /** The agents get other tools from now on. */
  /** Whether other programs can be at work in the sessions of an agent, where it can be shared. */
  sharingChanged(): void {
    for (const session of this.#sessions.values())
      if (session instanceof AgentSession && session.canBeShared) session.serversChanged();
  }

  serversChanged(): void {
    for (const session of [this.global, ...this.#sessions.values()]) session.serversChanged();
  }

  list(): Session[] {
    return [...this.#sessions.values()].flatMap(({ draft, session }) => (draft ? [] : [session]));
  }

  /** The chats of the list that worked on a branch. */
  onBranches(): BranchChat[] {
    return [...this.#sessions.values()].flatMap(({ draft, session, worksIn }) => {
      const { id, branch, createdAt, updatedAt, endedAt, archivedAt, run } = session;
      if (draft || !branch || !worksIn || archivedAt !== undefined || run || !isFullChat(session)) return [];
      const repository = familyOf(worksIn);
      return repository === undefined
        ? []
        : [{ id, branch, folder: worksIn, repository, createdAt, updatedAt, endedAt }];
    });
  }

  /** Not in the side chats, nor in the runs of tasks. */
  search(
    { text, computer = "", after }: Params<"session/search">,
    signal: AbortSignal,
  ): ReturnType<typeof searchChats> {
    const chats = this.list().filter((one) => isFullChat(one) && !one.run);
    const namesOf = ({ agent = "" }: Session) => [this.#agents.find(agent)?.name ?? "", computer];
    return searchChats(chats, { text, after, namesOf, logOf: (id) => this.#store.logOf(id), signal });
  }

  /**
   * Something waits for the person's answer. What an App asks where there is no conversation is in no list: only a page
   * that has that session open shows it.
   */
  isAsking(isOpen: (id: string) => boolean): boolean {
    return [this.global, ...this.#sessions.values()].some(
      ({ isAsking, session }) => isAsking && (session.agent !== undefined || isOpen(session.id)),
    );
  }

  /** The chats that a restart would break into. A side chat goes by the one it is beside. */
  brokenOff(): Session[] {
    return this.#pagesOf(this.#agentSessions().filter(({ breaksOff }) => breaksOff));
  }

  /** Where these terminals are, in the words that a person knows them by. */
  withTerminals(ids: string[]): Interrupted {
    return [this.global, ...this.#sessions.values()].flatMap((one) =>
      one.terminals.ids.some((id) => ids.includes(id))
        ? [
            {
              sessionId: one.session.id,
              title: one === this.global ? "Terminal in Tabs" : `Terminal in ${one.session.title || "New chat"}`,
            },
          ]
        : [],
    );
  }

  get isAtWork(): boolean {
    return this.#agentSessions().some(({ isAtWork }) => isAtWork);
  }

  #pagesOf(working: AgentSession[]): Session[] {
    return [...new Set(working.map(({ session }) => this.get(session.parentSessionId ?? session.id).session))];
  }

  /** Whether one of them sends something within so many ms. */
  isDueWithin(ms: number): boolean {
    return this.#agentSessions().some((one) => one.isDueWithin(ms));
  }

  #agentSessions(): AgentSession[] {
    return [...this.#sessions.values()].filter((one) => one instanceof AgentSession);
  }

  find(id: string): AgentSession | QuietSession | undefined {
    return id === this.global.session.id ? this.global : this.#sessions.get(id);
  }

  get(id: string): AgentSession | QuietSession {
    const session = this.find(id);
    if (!session) throw new Error("This chat does not exist");
    return session;
  }

  /** This page is gone, and with it the Apps that ran in it. */
  leaveApps(page: AppPageOpen): void {
    for (const { apps } of [this.global, ...this.#sessions.values()]) apps.leave(page);
  }

  /** For what only a conversation has. */
  withAgent(id: string): AgentSession {
    const session = this.get(id);
    if (session instanceof AgentSession) return session;
    throw new Error("There is no chat here: no agent works in it");
  }

  /** What was asked in this chat, after what was asked in the last others in its folder. The newest is at the end. */
  promptsFor(id: string): string[] {
    const here = this.withAgent(id);
    const { cwd } = here.session;
    const others = [...this.#sessions.values()]
      .filter((one) => one instanceof AgentSession)
      .filter(
        (one) => one !== here && !one.draft && isFullChat(one.session) && !one.session.run && one.session.cwd === cwd,
      )
      .toSorted((a, b) => b.session.updatedAt - a.session.updatedAt);
    const prompts: string[] = [];
    // Each log has to be read.
    for (const one of [here, ...others.slice(0, MOST_RECALLED_CHATS)])
      for (const words of one.promptsBack()) if (prompts.push(words) === MOST_RECALLED) return prompts.reverse();
    return prompts.reverse();
  }

  /** Starts a run of a scheduled task, whose id its prompt has. What it may do is the task's, which the chat asks for by itself. */
  beginRun({ id: task, agent, cwd, name, text }: ScheduledTask, run: string): string {
    const { id } = this.create(agent, cwd, [], { run: { task } });
    const chat = this.withAgent(id);
    try {
      chat.prompt([{ type: "text", text }], run);
      chat.rename(name);
    } catch (error) {
      this.dropDraft(id);
      throw error;
    }
    return id;
  }

  /** The folders of all chats and terminals, the one used last first. */
  foldersUsed(): string[] {
    const used = this.list().filter(({ noFolder }) => !noFolder);
    return used.toSorted((a, b) => b.updatedAt - a.updatedAt).map(({ cwd }) => cwd);
  }

  /** The chats that have a folder, the one that was used last first. `isOver`: it is put away, or goes on elsewhere. */
  chatsInFolders(): { id: string; cwd: string; twins: AgentSession["twins"]; isOver: boolean }[] {
    const all = this.list().filter((one) => one.agent !== undefined && !one.noFolder && !one.parentSessionId);
    return all
      .toSorted((a, b) => b.updatedAt - a.updatedAt)
      .map(({ id, cwd, archivedAt, run }) => {
        const chat = this.withAgent(id);
        const isOver = archivedAt !== undefined || run !== undefined || chat.gone !== undefined;
        return { id, cwd, twins: chat.twins, isOver };
      });
  }

  /** What of a chat does not go along to another computer, in words. */
  async staysOf(id: string): Promise<string[]> {
    const sides = this.list().filter(({ parentSessionId }) => parentSessionId === id);
    const tasks = this.#around.scheduled.all().filter(({ chat, next }) => chat === id && next !== undefined);
    return [
      ...(await this.withAgent(id).stays()),
      ...sides.map(({ title, full }) => `the ${full ? "other" : "side"} chat “${title}”`),
      ...tasks.map(({ name }) => `the scheduled task “${name}”`),
    ];
  }

  /** Has a scheduled task go on in a chat that is there. `run`: the id of what is sent. */
  goOnIn(chat: string, text: string, run: string): string {
    const { goneTo } = this.withAgent(chat);
    if (goneTo !== undefined) throw new Error(`Its chat goes on ${goneTo} now. Schedule it there`);
    this.withAgent(chat).promptDue([{ type: "text", text }], run);
    return chat;
  }

  /** A task is to go on in this chat: it is among the person's from now on, whatever its agent does with its own list. */
  takeForTask(id: string): { agent: string; cwd: string | undefined } {
    const chat = this.withAgent(id);
    const { parentSessionId, run, cwd, noFolder } = chat.session;
    // What a run may do is said by its own task, and that would not hold any more.
    if (run) throw new Error("This chat is a run of another task. Write in it first, then a task can go on in it");
    if (chat.draft || parentSessionId !== undefined) throw new Error("A task cannot go on in this chat");
    chat.keep();
    return { agent: chat.session.agent!, cwd: noFolder ? undefined : cwd };
  }

  /** Lets go of a run, unless the person went on with it. */
  dropRun(id: string): void {
    if (this.#sessions.get(id)?.session.run) this.remove(id);
  }

  /** Runs of a task that is not known any more would be nowhere to be seen. */
  adoptRuns(isKnown: (task: string) => boolean): void {
    for (const one of this.#agentSessions()) {
      const { run } = one.session;
      if (run && !isKnown(run.task)) one.adopt();
    }
  }

  #programOf(agent: string): AgentProgram {
    const program = this.#agents.find(agent);
    if (!program) throw new Error(`There is no agent called ${agent}`);
    return program;
  }

  /** A session without a prompt yet, its agent on the way. Whoever creates it drops it if none comes. */
  create(
    agent: string,
    folder: string | undefined,
    wanted: Setting[],
    { folders, ...of }: Pick<Session, "run" | "startedBy" | "folders"> = {},
    start?: Start,
  ): Session {
    const program = this.#programOf(agent);
    if (folder !== undefined) checkFolder(folder);
    folders?.forEach(checkFolder);
    const now = Date.now();
    const id = crypto.randomUUID();
    const place =
      folder === undefined ? { cwd: plainPath(this.#store.makeFolder(id)), noFolder: true as const } : { cwd: folder };
    const record: SessionRecord = {
      session: {
        id,
        agent,
        ...place,
        title: "",
        status: "idle",
        createdAt: now,
        updatedAt: now,
        ...of,
        ...withFolders(folders),
      },
      agentSessionId: null,
      state: { config: [], commands: [], usage: null },
    };
    const session = this.#add(program, record, { wanted, start });
    session.prepare();
    return session.session;
  }

  /**
   * A chat whose project is still to come: it is a kept one from the beginning. `like`: a draft of the same page, which
   * knows already what its agent can be set to. `by`: the request, which may be asked once more.
   */
  createFor(
    setup: Setup,
    {
      agent,
      cwd,
      config,
      like,
      by,
    }: { agent: string; cwd: string; config: Setting[]; like?: string | undefined; by: string },
  ): AgentSession {
    const before = this.setUpBy(by);
    if (before) return before;
    const program = this.#programOf(agent);
    const known = like === undefined ? undefined : this.#sessions.get(like);
    const state = known instanceof AgentSession && known.session.agent === agent ? known.state : undefined;
    const chosen = new Map(config);
    const now = Date.now();
    const record: SessionRecord = {
      session: {
        ...{
          id: crypto.randomUUID(),
          agent,
          cwd,
          title: `Set up ${setup.project}`,
          status: "idle",
          createdAt: now,
          updatedAt: now,
        },
        ...(setup.is !== "done" && { settingUp: { project: setup.project, is: setup.is } }),
      },
      agentSessionId: null,
      state: {
        config: (state?.config ?? []).map((one) =>
          chosen.has(one.id) ? ({ ...one, currentValue: chosen.get(one.id)! } as typeof one) : one,
        ),
        ...{ commands: [], usage: null, takesFolders: state?.takesFolders },
      },
      isUnasked: true,
      ...{ setup, setUpBy: by, wanted: config.map(([id, value]) => [id, value]) },
    };
    this.#store.save(record);
    const added = this.#add(program, record);
    this.#listener.onSession(added.session);
    return added;
  }

  setUpBy(request: string): AgentSession | undefined {
    return this.#agentSessions().find(({ setUpBy }) => setUpBy.request === request);
  }

  /** The chats whose project is on its way, with which one that is. */
  settingUp(): { chat: AgentSession; setup: string }[] {
    return this.#agentSessions().flatMap((chat) =>
      chat.setUpBy.setup === undefined ? [] : [{ chat, setup: chat.setUpBy.setup }],
    );
  }

  setFolders(id: string, folders: string[]): void {
    const session = this.withAgent(id);
    // One that is gone meanwhile may stay, or none of the others could be taken away.
    for (const folder of folders) if (!session.session.folders?.includes(folder)) checkFolder(folder);
    session.setFolders(withFolders(folders).folders);
  }

  /**
   * One with nothing in it: the person opens there what they want, and adds a chat if they like. With a `title` it keeps
   * that, whatever is said in it.
   */
  openEmpty({ cwd: folder, title: chosen, icon }: Params<"session/open_empty">): Session {
    if (folder !== undefined) checkFolder(folder);
    const now = Date.now();
    const id = crypto.randomUUID();
    const place =
      folder === undefined ? { cwd: plainPath(this.#store.makeFolder(id)), noFolder: true as const } : { cwd: folder };
    const title =
      chosen ??
      nextTitle(
        "New space",
        this.list().map((session) => session.title),
      );
    const record: SessionRecord = {
      session: { id, onlyTabs: {}, ...place, title, icon, status: "idle", createdAt: now, updatedAt: now },
      ...(chosen !== undefined && { renamed: true }),
      agentSessionId: null,
      state: { config: [], commands: [], usage: null },
      isUnasked: true,
    };
    this.#store.save(record);
    this.#sessions.set(id, new TabsSession(this.#around, record));
    this.#listener.onSession(record.session);
    return record.session;
  }

  /** A session that is a terminal. `agent`: the one whose own program is started in it. */
  createTerminal(agent: string | undefined, folder: string | undefined): Session {
    const { name, line } = this.#startOf({ agent });
    return this.#typeInTerminal(name, line, folder);
  }

  /** The shell of that Linux in WSL, in the same folder. */
  createWslTerminal(distro: string, folder: string | undefined): Session {
    const { name, line } = this.#startOf({ wsl: distro, cwd: folder });
    return this.#typeInTerminal(name, line, folder);
  }

  /** What a terminal is called at first, and what is typed into it. */
  #startOf({ agent, cwd, wsl }: Params<"terminal/create">): { name: string; line: string | undefined } {
    if (wsl !== undefined) return { name: wsl, line: `${wslLine(wsl, cwd)}\r` };
    const program = agent === undefined ? undefined : this.#programOf(agent);
    if (program && !isInTerminal(program)) throw new Error(`${program.name} is not installed for the terminal`);
    return { name: program?.name ?? "Terminal", line: program?.cli && `${lineOf(program.cli)}\r` };
  }

  /** `line` installs the agent. The person starts it, who sees it first. One that is there for that already is enough. */
  install(agent: string, line: string): Session {
    const there = this.list().find(({ installs }) => installs?.agent === agent);
    if (there) return there;
    const name = this.#nameOf(agent);
    return this.#typeInTerminal(`Install ${name}`, line, undefined, { installs: { agent, name } });
  }

  async runInstall(id: string): Promise<void> {
    const session = this.get(id);
    const { installs } = session.session;
    const line = installs && this.#agents.find(installs.agent)?.install;
    if (!(session instanceof TerminalSession) || line === undefined)
      throw new Error("This terminal is not there to install an agent");
    await session.install(line);
  }

  signIn(agent: string, line: string): Session {
    return this.#typeInTerminal(`Sign in to ${this.#nameOf(agent)}`, line, undefined, { signsInTo: agent });
  }

  /** Its own program updates it. A page where a chat is to begin with it then hears what that can be set to. */
  async update(agent: string): Promise<void> {
    await updateAgent(this.#programOf(agent));
    this.#begunAnew(agent);
  }

  /** The same for one that somebody has signed in to, with nothing to see but the page for that. */
  async signInUnseen(
    agent: string,
    isAway: boolean,
    attempt: string,
    onPage: (page: SignInPage) => void,
  ): Promise<void> {
    const program = this.#programOf(agent);
    await this.#agents.going.run(agent, isAway ? "away" : "here", attempt, onPage, (told) =>
      signInItself(program, isAway, told),
    );
    this.#begunAnew(agent);
  }

  #begunAnew(agent: string): void {
    for (const session of this.#sessions.values()) {
      if (!(session instanceof AgentSession) || session.session.agent !== agent) continue;
      session.agentChanged();
      if (session.draft) session.prepare();
    }
  }

  /** The same with the agent's own program. `isAway`: for somebody who is not at this computer. */
  signInWithItself(agent: string, isAway: boolean): Session {
    return this.signIn(agent, this.#signInLine(agent, isAway));
  }

  #signInLine(agent: string, isAway: boolean): string {
    const program = this.#programOf(agent);
    const line = signInLineOf(program, isAway);
    if (line === undefined) throw new Error(`Nobody knows here how to sign in to ${program.name}`);
    return `${line}\r`;
  }

  #nameOf(agent: string): string {
    return this.#around.agents.find(agent)?.name ?? agent;
  }

  /** A session that is a terminal, with a line typed into it. */
  #typeInTerminal(
    name: string,
    first: string | undefined,
    folder?: string,
    more?: Pick<Session, "signsInTo" | "installs">,
  ): Session {
    if (folder !== undefined) checkFolder(folder);
    const now = Date.now();
    const place = folder === undefined ? { cwd: plainPath(homedir()), noFolder: true as const } : { cwd: folder };
    const beside = this.list().filter(({ cwd, noFolder }) => (noFolder ? undefined : cwd) === folder);
    const title = nextTitle(
      name,
      beside.map((session) => session.title),
    );
    const record: SessionRecord = {
      session: { id: crypto.randomUUID(), ...more, ...place, title, status: "idle", createdAt: now, updatedAt: now },
      agentSessionId: null,
      state: { config: [], commands: [], usage: null },
    };
    this.#store.save(record);
    const { session } = record;
    this.#sessions.set(session.id, new TerminalSession(this.#around, record, first));
    this.#listener.onSession(session);
    return session;
  }

  /** Opens a tab beside a session, or goes to the one that is there. `isAway`: for somebody who is not at this computer. */
  openTab(params: Params<"bench/open">, isAway = false): string | Promise<string> {
    const session = this.get(params.sessionId);
    const { bench, apps, terminals } = session;
    const isChosen = params.kind === "file" && params.chosen === true;
    if (session === this.global && !ALONE.has(params.kind) && !isChosen) throw new Error("This needs a chat");
    if (params.kind === "blank") return bench.open({ id: `blank-${crypto.randomUUID()}`, kind: "blank" });
    if (params.kind === "own") {
      const { app, instead } = params;
      this.#around.servers.mustHaveOwn(app);
      return bench.open({ id: app, kind: "own", app }, instead);
    }
    if (params.kind === "details" || params.kind === "plan" || params.kind === "files" || params.kind === "desktop")
      return bench.open({ id: params.kind, kind: params.kind }, params.instead);
    if (params.kind === "subagent") {
      const { call, agent, chat, title, instead } = params;
      // A side chat or another chat in a tab: what it does is followed beside the chat of the list, too.
      if (chat !== undefined && this.withAgent(chat).session.parentSessionId !== session.session.id)
        throw new Error("This chat does not belong here");
      const id = `subagent-${Bun.hash(JSON.stringify([chat ?? null, call, agent ?? null])).toString(36)}`;
      const of = { call, ...(agent !== undefined && { agent }), ...(chat !== undefined && { chat }) };
      return bench.open({ id, kind: "subagent", ...of, title }, instead);
    }
    if (params.kind === "screen") {
      const { of, name, instead } = params;
      return bench.open({ id: `screen-${of}`, kind: "screen", of, name }, instead);
    }
    if (params.kind === "far") {
      const { of, name, is, tab, instead } = params;
      return bench.open({ id: `far-${tab}`, kind: "far", of, name, is, tab }, instead);
    }
    if (params.kind === "disk") {
      const { path, of, instead } = params;
      const tab = { id: `disk-${crypto.randomUUID()}`, kind: "disk", path, ...(of !== undefined && { of }) } as const;
      return bench.open(tab, instead);
    }
    if (params.kind === "file") return session.openFile(params.path, params.instead, isChosen, params.preview);
    // Its shell would be in a folder that another one takes the place of.
    if (params.kind === "terminal" && session instanceof AgentSession && session.waitsForProject)
      throw new Error("The project of this chat is not here yet");
    if (params.kind === "terminal") {
      const { instead, signsInTo, start } = params;
      if (start) {
        const { cwd } = start;
        if (cwd !== undefined) checkFolder(cwd);
        const { name, line } = this.#startOf(start);
        return terminals.add(instead, line, { name, cwd });
      }
      if (signsInTo === undefined)
        return terminals.add(instead, params.for === "browser" ? this.#around.web.allowing : undefined);
      return terminals.add(instead, this.#signInLine(signsInTo, isAway));
    }
    if (params.kind === "chat") {
      if (params.agent !== undefined) return this.#openChat(session, params.agent, params.instead);
      if (params.chat !== undefined) return this.#openAgain(session, params.chat, params.instead);
      return this.openSide(params.sessionId, params);
    }
    if (params.kind === "app" && params.chat !== undefined) {
      const { appId, chat } = params;
      const of = this.#chatIn(session, chat);
      return bench.open({ id: `app-${appId}`, kind: "app", appId, ...of.apps.tab(appId), chat });
    }
    const show = (appId: string, instead?: string) => {
      const there = bench.all.find((tab) => tab.kind === "app" && tab.appId === appId);
      return bench.open({ id: there?.id ?? `app-${appId}`, kind: "app", appId, ...apps.tab(appId) }, instead);
    };
    if (params.kind === "app") return show(params.appId);
    if (params.kind === "web") return bench.openWeb(params.url, params.instead, params.engine);
    return apps.open(params).then((appId) => {
      const before = bench.all.find((tab) => tab.kind === "app" && apps.isAgain(appId, tab.appId));
      // The file may be another by now. It stays where the person has it.
      if (before) bench.change(before.id, () => ({ id: `app-${appId}`, kind: "app", appId, ...apps.tab(appId) }));
      return show(appId, params.instead);
    });
  }

  /** A chat in a tab of a session, in the same folder, with an agent of the person's choice. */
  #openChat(host: BaseSession, agent: string, instead: string | undefined): string {
    const { id: parentSessionId, cwd, folders, noFolder, parentSessionId: isInAnother, run } = host.session;
    const program = this.#programOf(agent);
    const holds = host instanceof AgentSession || host instanceof TabsSession;
    if (!holds || host.draft || isInAnother !== undefined || run) throw new Error("No chat can be added here");
    if (host instanceof AgentSession && host.waitsForProject)
      throw new Error("The project of this chat is not here yet");
    const now = Date.now();
    const id = crypto.randomUUID();
    const place = { cwd, ...(noFolder && { noFolder }), ...withFolders(folders) };
    const record: SessionRecord = {
      session: {
        id,
        agent,
        parentSessionId,
        full: true,
        ...place,
        title: "",
        status: "idle",
        createdAt: now,
        updatedAt: now,
      },
      agentSessionId: null,
      state: { config: [], commands: [], usage: null },
    };
    this.#store.save(record);
    const chat = this.#add(program, record);
    this.#listener.onSession(chat.session);
    chat.prepare();
    return host.bench.open(chatTab(id, ""), instead);
  }

  #chatIn(host: BaseSession, id: string): AgentSession {
    const chat = this.withAgent(id);
    if (!chat.session.full || chat.session.parentSessionId !== host.session.id)
      throw new Error("This chat does not belong here");
    return chat;
  }

  #openAgain(host: BaseSession, id: string, instead: string | undefined): string {
    return host.bench.open(chatTab(id, this.#chatIn(host, id).session.title), instead);
  }

  /**
   * Opens a side chat in a tab of its own beside a session. Its agent starts with the first prompt, and knows what was
   * said up to then.
   */
  openSide(
    parentId: string,
    { instead, prompt }: { instead?: string | undefined; prompt?: PromptContent[] | undefined } = {},
  ): string {
    const { session: parent, state, bench } = this.withAgent(parentId);
    const program = this.#agents.find(parent.agent ?? "");
    if (!program || parent.parentSessionId !== undefined) throw new Error("A side chat has none of its own");
    // Else it would fail with the first question. Until the agent has started nobody knows.
    const told = state.config.filter((option) => !isOurs(option));
    if (told.length > 0 && !onlyReading(told)) throw readsNever(program.name);
    const now = Date.now();
    const id = crypto.randomUUID();
    const record: SessionRecord = {
      session: {
        ...parent,
        id,
        parentSessionId: parentId,
        run: undefined,
        title: "",
        status: "idle",
        asking: undefined,
        takeover: undefined,
        said: undefined,
        unseen: undefined,
        busySince: undefined,
        askedAt: undefined,
        createdAt: now,
        updatedAt: now,
      },
      agentSessionId: null,
      // Set as its parent is, but for the mode.
      state: { config: state.config, commands: state.commands, usage: null },
    };
    this.#store.save(record);
    this.#listener.onSession(this.#add(program, record).session);
    const tabId = bench.open({ id: chatTabId(id), kind: "chat", title: "Side chat", sessionId: id }, instead);
    if (prompt) this.withAgent(id).prompt(prompt);
    return tabId;
  }

  /**
   * Begins another chat with all that was said in one before this prompt, or with all of it. Its agent knows that, and
   * nothing of the rest.
   */
  branch(from: string, seq?: number): { session: Session; prompt: PromptContent[] } {
    const chat = this.withAgent(from);
    const { agent = "", cwd, folders, noFolder, title } = chat.session;
    if (!isFullChat(chat.session)) throw new Error("A side chat has none of its own");
    const program = this.#programOf(agent);
    const { config, commands } = chat.state;
    const { log, ...known } = seq === undefined ? chat.whole() : chat.before(seq);
    const now = Date.now();
    const id = crypto.randomUUID();
    const record: SessionRecord = {
      session: {
        ...{ id, agent, cwd, ...(noFolder && { noFolder }), ...withFolders(folders) },
        ...{ title: this.#nextTitle(title), status: "idle", createdAt: now, updatedAt: now },
      },
      renamed: true,
      agentSessionId: null,
      state: { config, commands, usage: null },
      ...known,
      ...(known.from === undefined && { seen: 0, backTo: undefined }),
    };
    this.#store.save(record);
    this.#store.copy(from, id, log);
    const added = this.#add(program, record);
    added.begunFrom(chat.session);
    this.#listener.onSession(added.session);
    added.prepare();
    if (seq === undefined) return { session: added.session, prompt: [] };
    const files = this.#store.filesOf(from) + sep;
    const prompt = chat
      .sent(seq)
      .map((block) =>
        block.type === "path" && block.path.startsWith(files)
          ? { ...block, path: join(this.#store.filesOf(id), block.path.slice(files.length)) }
          : block,
      );
    return { session: added.session, prompt };
  }

  /** A chat from another computer goes on here, in this folder. Its agent, or another one of here, is told all of it. */
  take(
    { from, title, agent, by, config, icon, files, named }: Params<"session/take">,
    { cwd, top, log, left }: { cwd: string; top: string; log: string; left: string[] },
  ): Session {
    const here = this.#agents.installed();
    const isHere = (wanted: string | undefined) => here.find(({ id }) => id === wanted);
    const program = this.#programOf((isHere(by) ?? isHere(agent) ?? here[0])?.id ?? agent);
    const now = Date.now();
    const id = crypto.randomUUID();
    const record: SessionRecord = {
      session: { id, agent: program.id, cwd, title, icon, status: "idle", createdAt: now, updatedAt: now },
      renamed: true,
      agentSessionId: null,
      seen: 0,
      // What another agent is set to means nothing to this one, least of all what it may do.
      state: { config: program.id === agent ? (config as SessionState["config"]) : [], commands: [], usage: null },
    };
    try {
      this.#store.receive(
        id,
        files,
        renamed(log, [[named.files, this.#store.filesOf(id)], ...named.tops.map((one) => [one, top] as const)]),
      );
      this.#store.save(record);
      const added = this.#add(program, record);
      added.begunFrom({ id: from.sessionId, title }, { computer: from.computer, left });
      this.#listener.onSession(added.session);
      added.prepare();
      return added.session;
    } catch (error) {
      if (this.#sessions.has(id)) this.remove(id);
      else this.#store.remove(id);
      throw error;
    }
  }

  /** The same for a chat that was here before: `log` has what was said since, and it goes on where it was. */
  takeBack(
    id: string,
    { from, title, agent, by, icon, files, named }: Params<"session/take">,
    { top, log, left }: { top: string; log: string; left: string[] },
  ): Session {
    const chat = this.withAgent(id);
    chat.mustBeDone();
    const text = renamed(log, [
      [named.files, this.#store.filesOf(id)],
      ...named.tops.map((one) => [one, top] as const),
    ]);
    const events = text.split("\n").flatMap((line) => (line ? [JSON.parse(line) as SessionEvent] : []));
    this.#store.receiveFiles(id, files);
    chat.comesBack(events, { id: from.sessionId, title, icon }, { computer: from.computer, left });
    this.archive(id, false);
    const wanted = this.#agents.installed().find((one) => one.id === (by ?? agent));
    if (wanted && wanted.id !== chat.session.agent) this.changeAgent(id, wanted.id);
    else chat.prepare();
    return chat.session;
  }

  /** "Fix it", "Fix it (2)", "Fix it (3)". */
  #nextTitle(title: string): string {
    const name = title.replace(/ \(\d+\)$/, "");
    const taken = new Set(this.list().map((one) => one.title));
    for (let i = 2; ; i++) if (!taken.has(`${name} (${i})`)) return `${name} (${i})`;
  }

  /** Another agent goes on with a session, or the first one begins in it. One of tabs gets it in a tab, and stays one. */
  changeAgent(id: string, agent: string): void {
    const program = this.#programOf(agent);
    const session = this.get(id);
    if (session instanceof AgentSession) session.handTo(program, this.#offerOf(program.id));
    else if (session instanceof TabsSession)
      this.#openChat(session, agent, session.bench.state.tabs.find(({ kind }) => kind === "blank")?.id);
    else this.#addChat(session, program);
  }

  /** The session stays the same one, with its place in the list and its tabs. Its own terminal goes on in a tab. */
  #addChat(before: QuietSession, program: AgentProgram): void {
    const { id, installs, signsInTo } = before.session;
    if (before === this.global || installs || signsInTo) throw new Error("No chat can be added here");
    if (before.isAsking) throw new Error("An App here waits for your answer. Give that first");
    const { main } = before.terminals;
    // A terminal without a folder is in the home folder, which is not one for an agent.
    const moves = before.session.noFolder;
    // What can fail comes before the other one ends.
    const folder = moves ? { cwd: plainPath(this.#store.makeFolder(id)) } : {};
    const { session, bench = [], renamed, defaultTitle: _, ...rest } = before.handOver();
    const own: BenchTab[] = main
      ? [{ id: main.id, kind: "terminal", title: renamed ? "Terminal" : session.title, ended: main.ended }]
      : [];
    const stay = (tab: BenchTab): BenchTab =>
      tab.kind === "terminal"
        ? { ...tab, cwd: tab.cwd ?? session.cwd }
        : tab.kind === "file"
          ? { ...tab, brought: true }
          : tab;
    // In a blank one the agent was chosen, if there is one.
    const tabs = [...own, ...bench.filter(({ kind }) => kind !== "blank")];
    const record: SessionRecord = {
      ...rest,
      ...(renamed && { renamed }),
      session: {
        ...session,
        agent: program.id,
        ...folder,
        updatedAt: Date.now(),
      },
      bench: moves ? tabs.map(stay) : tabs,
      // Its first prompt gives it a name, unless the person did.
      isUnasked: true,
    };
    this.#store.save(record);
    const next = this.#add(program, record);
    before.apps.goOnIn(next.apps);
    before.terminals.goOnIn(next.terminals);
    this.#listener.onSession(next.session);
    next.prepare();
    this.#listener.onState(id, next.state);
  }

  /** The one that goes on with this session of the agent, or did before it got another agent. */
  of(agent: string, agentSessionId: string): Session | undefined {
    for (const one of this.#sessions.values())
      if (one instanceof AgentSession && one.idIn(agent) === agentSessionId) return one.session;
    return undefined;
  }

  /** Those that another program may go on with: of these, and those where something waits until it rests. */
  toFollow(open: Set<string>): AgentSession[] {
    return [...this.#sessions.values()].filter(
      (one): one is AgentSession =>
        one instanceof AgentSession && (open.has(one.session.id) || one.toFollow?.waits === true),
    );
  }

  /** One of which only the title is known here yet. */
  unread(id: string): AgentSession | undefined {
    const one = this.get(id);
    return one instanceof AgentSession && one.isUnread ? one : undefined;
  }

  /** Has these sessions of an agent among the chats, as they are now. */
  sync(agent: string, past: PastSession[]): void {
    const program = this.#programOf(agent);
    const known = new Map(this.#agentSessions().map((one) => [one.idIn(agent), one]));
    for (const { id: agentSessionId, title, cwd, updatedAt } of past) {
      const one = known.get(agentSessionId);
      if (one?.isSynced) one.resync(title, updatedAt);
      if (one || this.#deleted.has(agentSessionId)) continue;
      const id = crypto.randomUUID();
      const record: SessionRecord = {
        session: { id, agent, cwd, title: title || "Untitled chat", status: "idle", createdAt: updatedAt, updatedAt },
        agentSessionId,
        state: { config: [], commands: [], usage: null },
        synced: true,
      };
      this.#store.save(record);
      this.#listener.onSession(this.#add(program, record).session);
    }
  }

  /** Something was written in these a moment ago. */
  wentOn(agent: string, agentSessionIds: string[]): void {
    if (agentSessionIds.length === 0) return;
    const those = new Set(agentSessionIds);
    for (const one of this.#agentSessions())
      if (one.isSynced && those.has(one.idIn(agent) ?? "")) one.resync("", Date.now());
  }

  /** Takes away those last used before then that are only here because an agent has them. The agents keep them. */
  dropSynced(before = Infinity): void {
    for (const one of this.#agentSessions())
      if (one.isSynced && one.session.pinnedAt === undefined && one.session.updatedAt < before)
        this.#drop(one.session.id);
  }

  /** Makes a session of one that its agent told. */
  add(agent: string, { past, entries, config }: Told): Session {
    const known = this.of(agent, past.id);
    if (known) return known;
    const program = this.#programOf(agent);
    const { cwd, updatedAt } = past;
    const id = crypto.randomUUID();
    const title = past.title || "Untitled chat";
    const record: SessionRecord = {
      session: { id, agent, cwd, title, status: "idle", createdAt: Date.now(), updatedAt },
      agentSessionId: past.id,
      state: { config, commands: [], usage: null },
    };
    this.#store.save(record);
    const added = this.#add(program, record);
    added.withoutSecrets(entries).forEach((entry, i) => added.events.add({ seq: i + 1, at: updatedAt, ...entry }));
    added.write();
    this.#listener.onSession(added.session);
    return added.session;
  }

  /** Takes a tab from one to another, or to Global or from there. */
  async sendTab(id: string, tabId: string, to: string): Promise<string> {
    const [from, there] = [this.get(id), this.get(to)];
    if (from === there) throw new Error("This tab is there already");
    if (there.draft || there.session.parentSessionId !== undefined) throw new Error("This chat has no tabs");
    return await there.takeTab(from, tabId);
  }

  /** Takes a tab away from all of them. */
  dropTab(tabId: string): void {
    for (const { bench } of this.#sessions.values()) bench.drop(tabId);
  }

  async configure(id: string, configId: string, value: string | boolean): Promise<void> {
    const chat = this.withAgent(id);
    if (!(await chat.configure(configId, value))) return;
    for (const one of this.#agentSessions())
      if (one !== chat && one.session.agent === chat.session.agent)
        one
          .followChosen()
          .catch((error: unknown) => console.warn(`Chat ${one.session.id} stays as it was set:`, error));
  }

  isDraft(id: string): boolean {
    return this.#sessions.get(id)?.draft ?? false;
  }

  /** Ends a session that never had a prompt. Any other stays. */
  dropDraft(id: string | undefined): void {
    const session = id === undefined ? undefined : this.#sessions.get(id);
    if (!session?.draft) return;
    this.#sessions.delete(session.session.id);
    session.endTabs();
    session.end();
    this.#store.remove(session.session.id);
  }

  remove(id: string): void {
    const session = this.get(id);
    const known = session instanceof AgentSession ? session.idsInAgents : [];
    this.#drop(id);
    if (known.length === 0) return;
    for (const one of known) this.#deleted.add(one);
    this.#store.saveDeleted(this.#deleted);
  }

  #drop(id: string): void {
    const session = this.get(id);
    if (session === this.global) throw new Error("Tabs cannot be removed");
    this.#sessions.delete(id);
    if (session instanceof AgentSession) session.reportGone();
    session.endTabs();
    for (const tab of session.bench.all) if (tab.kind === "web") this.#around.web.gone(tab.id);
    session.end();
    this.#store.remove(id);
    this.#onRemoved(id);
    // It may be a run that was not over: its own end tells nobody.
    this.#around.scheduled.gone(id);
    for (const [side, { session: one }] of this.#sessions) if (one.parentSessionId === id) this.remove(side);
    const { full, parentSessionId = "" } = session.session;
    const host = this.#sessions.get(parentSessionId);
    if (!host) return;
    const isIts = (tab: BenchTab) => (tab.kind === "terminal" || tab.kind === "far_terminal") && tab.chat === id;
    host.bench.close(host.bench.state.tabs.filter(isIts).map((tab) => tab.id));
    for (const tab of host.bench.all)
      if (
        (full && tab.kind === "chat" && tab.sessionId === id) ||
        ((tab.kind === "app" || tab.kind === "subagent") && tab.chat === id)
      )
        host.bench.drop(tab.id);
  }

  /** The node starts again in a moment: what works goes on until then. */
  async hold(): Promise<void> {
    const holding = this.#agentSessions().map((one) =>
      one.hold().catch((error: Error) => console.warn(`The agent of ${one.session.id} ends with this node:`, error)),
    );
    await Promise.race([Promise.all(holding), Bun.sleep(HOLDING_MS)]);
  }

  /** The node stops. The terminals go on without it. */
  /** Finds the servers that the agents have left listening, and tells their chats. */
  async lookForServers(): Promise<void> {
    const all = await this.#localServers.look();
    for (const session of this.#agentSessions()) session.hasServers(all);
  }

  close(): void {
    clearInterval(this.#tidying);
    for (const [id, session] of this.#sessions) {
      this.dropDraft(id);
      session.end();
    }
    this.global.end();
  }
}

/** The tab in which another chat of a session is. */
const chatTab = (id: string, title: string): BenchTab => ({
  ...{ id: chatTabId(id), kind: "chat", title: title || "New chat", sessionId: id },
});

const withFolders = (folders: string[] = []): Pick<Session, "folders"> =>
  folders.length > 0 ? { folders: [...new Set(folders)] } : {};

function checkFolder(path: string): void {
  if (!isAbsolute(path) || !statSync(path, { throwIfNoEntry: false })?.isDirectory())
    throw new Error(`${path} is not a folder`);
}

/**
 * A log with other places in the place of those, as paths and as addresses of files. A folder whose name only begins the
 * same is another one.
 */
function renamed(log: string, places: (readonly [from: string, to: string])[]): string {
  const inJson = (text: string) => JSON.stringify(text).slice(1, -1);
  let text = log;
  for (const [from, to] of places)
    for (const as of [(path: string) => path, (path: string) => pathToFileURL(path).href]) {
      const wanted = new RegExp(`${RegExp.escape(inJson(as(from)))}(?![\\w-]|\\.\\w)`, "g");
      text = text.replace(wanted, () => inJson(as(to)));
    }
  return text;
}
