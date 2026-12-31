import {
  type EnvChange,
  MOVES_SINCE,
  PINS_SINCE,
  SETS_UP_SINCE,
  type MoveSent,
  type Method,
  type Params,
  type PlacesThere,
  type Results,
  type Session,
  type Setup,
} from "@veynode/protocol";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative } from "node:path";

import { isBusy } from "../acp/base-session";
import type { Doing, Following } from "../acp/following";
import { type AgentSession, IDLE_TERMINALS } from "../acp/session";
import type { Sessions } from "../acp/sessions";
import { plainPath } from "../programs";
import type { Leaving, SessionStore, Told, Twin } from "../store/session-store";
import {
  changesIn,
  type EnvDifference,
  envDifferences,
  envFilesOf,
  envInCommon,
  envKey,
  envToGive,
  hashesOf,
  installOf,
  keepLock,
  lockKeyOf,
  mustBeAsAsked,
  putEnv,
  wantsOf,
} from "./moving-env";
import {
  commitsOf,
  type FolderState,
  findRepository,
  freeName,
  goesOnFrom,
  hasStagedApart,
  hiddenIn,
  isClean,
  isSame,
  known,
  layBack,
  MOST_BYTES,
  pack,
  pointersIn,
  repositoryOf,
  slugOf,
  stateOf,
  unpack,
} from "./moving-git";
import { LostAnswer, type OnSent } from "./others";

type Options = {
  sessions: Sessions;
  store: SessionStore;
  /** What this computer is called. */
  name: () => string;
  nameOf: (computer: string) => string;
  isOnline: (computer: string) => boolean;
  /** Keeps this computer from falling asleep for a chat that is to go. `asks`: that waits for the person first. */
  stayAwake: (sessionId: string, why: Doing | undefined) => void;
  /** One goes by itself, as the person had said: `taken` is what it is there. `changed`: its folder here has, since. */
  onGone: (sessionId: string, taken: Session, computer: string, changed: boolean) => void;
  /** Of what another program does in a chat, such as its agent in a terminal. */
  elsewhere: Pick<Following, "doing" | "catchUp">;
  /** This computer in the account. */
  device: () => string | undefined;
  /** Those a chat can have here. */
  agents: () => { id: string; name: string }[];
  ask: <M extends Method>(
    computer: string,
    since: number,
    method: M,
    params: Params<M>,
    onSent?: OnSent,
  ) => Promise<Results[M]>;
  onSent: (moves: MoveSent[]) => void;
};

/** An agent that is done may begin again at once, such as when something in the background is over. */
const SETTLE_MS = 2000;
/** Nothing tells when another program is done in a chat that nobody looks at. */
const ELSEWHERE_MS = 2000;
/** How often the other computer is asked how far a project is that comes along. */
const BRINGS_MS = 1000;
const KEPT = {
  command: "A command still runs in the background",
  prompt: "Something waits to be sent",
  works: "Its agent is at work in a terminal",
  asks: "Its agent waits for you in a terminal",
  wakes: "Its agent is to go on by itself later",
  chats: "A chat that it gave work to is still at it",
} as const;
/** Of `session/find_copy`. */
const MOST_CHATS = 50;
/** When the connection was lost, the other computer is asked after so long whether it has the chat. */
const ASKS_AGAIN_MS = [500, 2000, 5000, 10_000];
/** `%`: the computer it was to go back to. */
const WHY_NOT_BACK = {
  chat: "The chat it was on % is gone, or has gone on there. Choose a new folder.",
  work: "An agent is at work in its folder on %. Wait until it is done, or choose a new folder.",
  changes: "Its folder on % has changed since. Choose a new folder.",
  unread: "What was said in it on % cannot be read now. Choose a new folder.",
  branch: "It is on another branch here than when it came, or that has lost commits. Choose a new folder.",
} satisfies Record<NonNullable<NonNullable<PlacesThere["back"]>["taken"]>, string>;

const ENV_ASKS: Record<EnvChange["is"], (path: string, computer: string) => string> = {
  new: (path, computer) => `There is no ${path} on ${computer}.`,
  changed: (path, computer) => `${path} has changed here, and not on ${computer}.`,
  both: (path, computer) => `${path} has changed here and on ${computer}.`,
};

/** Of what a chat did not bring along. */
const UNHEARD = "what was said in a terminal";
const LFS = "which Git LFS keeps";
/** So many are named one by one. */
const MOST_NAMED = 20;

/** It is at another computer already, and the person did not mean just that. */
class HadArrived extends Error {}

type Looked = {
  name: string;
  found: { agents: string[] } | null;
  back: { taken?: keyof typeof WHY_NOT_BACK | undefined } | undefined;
  env: EnvDifference[];
  /** The one that goes on there. */
  agent: string;
};

/** The person has to choose before it goes back: why, in whole sentences. */
class Asks extends Error {
  constructor(readonly why: string[]) {
    super(why.join(" "));
  }
}

/** It cannot go now, but will by itself: `doing` has to end first. Without that it only has to be tried again. */
class NotYet extends Error {
  constructor(
    message: string,
    readonly doing?: Doing,
  ) {
    super(message);
  }
}

/** Nearly all of it goes in base64. The person knows how large their files are, and not that. */
const rawOf = (bytes: number): number => Math.round((bytes * 3) / 4);

/** Undefined for what is not in the home folder. */
function inHome(path: string): string | undefined {
  const way = relative(homedir(), path);
  return way === "" || way.startsWith("..") || way === path ? undefined : plainPath(way);
}

/**
 * Has a chat go on at another computer. The nodes do it between them, so it does not end with the page that asked for it.
 * Here nothing changes until the other one has all of it, and then the chat is only archived, or left where it is while
 * something runs in its terminals.
 */
export class Moving {
  readonly #options: Options;
  readonly #under = new Set<string>();
  /** The moves that are being laid out here. */
  readonly #taking = new Map<string, Promise<Session>>();
  /** They are laid out one after the other: two at once would both find the same folder free. */
  #lastTaken: Promise<unknown> = Promise.resolve();
  /** Those that another computer may have, while it is asked. */
  readonly #settling = new Map<string, Promise<Session | undefined>>();

  /** How far those are that are on their way. */
  readonly #sent = new Map<string, MoveSent>();

  /** Those that go back to where they were: who presses twice means one move. */
  readonly #goingBack = new Map<string, Promise<Results["session/move_back"]>>();

  /** Those that go once their agent is done, each with when it is looked at next. */
  readonly #checks = new Map<string, Timer>();
  readonly #timers = new Map<string, Timer>();
  /** What the person said last of a project that could not come along. */
  readonly #pressed = new Map<string, "again" | "git">();
  #isClosed = false;

  constructor(options: Options) {
    this.#options = options;
  }

  /** Something changed beside the sessions, or in what one does in the background, which may never be still. */
  look(sessionId?: string): void {
    if (sessionId === undefined) for (const { id } of this.#options.sessions.list()) this.#settle(id);
    for (const session of this.#options.sessions.list())
      if ((sessionId ?? session.id) === session.id) this.hear(session, false);
  }

  /** A chat is on its way, from here or to here. */
  get isAtWork(): boolean {
    return this.#under.size > 0 || this.#taking.size > 0;
  }

  close(): void {
    this.#isClosed = true;
    for (const timer of this.#timers.values()) clearTimeout(timer);
    for (const timer of this.#checks.values()) clearTimeout(timer);
  }

  async plan({ sessionId, ...plan }: Params<"session/move_when_done">): Promise<void> {
    // The person is still here to hear what cannot be.
    const { name, found } = await this.#look(sessionId, plan.to, plan.near);
    const computer = this.#options.nameOf(plan.to);
    if (!found && !plan.bring) throw new Error(notFound(name, computer));
    if (this.#under.has(sessionId)) throw new Error("This chat is on its way already");
    this.#options.sessions.withAgent(sessionId).setPlan(plan, { computer });
  }

  /** Goes on with a project that could not come along (`Params<"session/setup">`). */
  goesOn(sessionId: string, to: "again" | "git"): void {
    const chat = this.#options.sessions.withAgent(sessionId);
    if (!chat.plan?.bring) throw new Error("There is nothing to go on with");
    this.#pressed.set(sessionId, to);
    chat.setPlan(chat.plan, { computer: this.#options.nameOf(chat.plan.to) });
  }

  /** Has the project come to the other computer, before the chat does. Whether it is there. */
  async #brings(chat: AgentSession): Promise<boolean> {
    const { plan } = chat;
    if (!plan?.bring) return true;
    const { id: sessionId, cwd } = chat.session;
    const repository = await repositoryOf(cwd);
    const from = this.#options.device();
    if (!repository || from === undefined) throw new Error("This chat cannot go on at another computer now");
    const { top, main } = repository;
    const pressed = this.#pressed.get(sessionId);
    this.#pressed.delete(sessionId);
    // What is not committed, and files such as `.env`, come with the chat.
    const setup = await this.#options.ask(plan.to, SETS_UP_SINCE, "project/set_up", {
      ...{ id: plan.bring.id, under: plan.bring.under, from, path: plainPath(top), within: "", to: pressed },
      ...{ name: basename(main), fromHome: inHome(main), changes: false, env: false, install: false },
    });
    // The person may have changed their mind meanwhile.
    if (chat.plan !== plan) return false;
    const computer = this.#options.nameOf(plan.to);
    if (setup.is === "done") {
      chat.movesAfter(undefined);
      chat.setPlan({ ...plan, bring: undefined, near: setup.folder }, { computer });
      return true;
    }
    chat.movesAfter({ ...setup, from: this.#options.name(), to: computer });
    const waits = setup.is === "failed" && setup.why?.kind === "git" && setup.why.installing;
    if (setup.is === "going" || setup.is === "waiting" || waits) this.#looksAgain(sessionId, BRINGS_MS);
    else chat.setPlan(plan, { computer, why: whyNotThere(setup, computer), failed: true });
    return false;
  }

  stay(sessionId: string): void {
    if (this.#under.has(sessionId)) throw new Error("This chat is on its way already");
    const chat = this.#options.sessions.withAgent(sessionId);
    const { plan } = chat;
    chat.setPlan(undefined, undefined);
    if (!plan?.bring) return;
    chat.movesAfter(undefined);
    const { id } = plan.bring;
    if (this.#options.isOnline(plan.to))
      void this.#options.ask(plan.to, SETS_UP_SINCE, "project/stop", { id }).catch(() => {});
  }

  /** Something changed in a session. `settles`: it is looked at once nothing has for a moment. */
  hear({ id, agent, move, status }: Session, settles = true): void {
    if (agent !== undefined && status === "idle") this.#settle(id);
    if (agent === undefined || !move || this.#under.has(id) || this.#isClosed) return;
    // Who goes on here has seen it.
    if (move.failed) return status === "idle" ? undefined : this.stay(id);
    if (!settles && this.#timers.has(id)) return;
    this.#looksAgain(id, SETTLE_MS);
  }

  #looksAgain(id: string, ms: number): void {
    clearTimeout(this.#timers.get(id));
    if (!this.#isClosed) this.#timers.set(id, setTimeout(() => void this.#goes(id), ms).unref());
  }

  async #goes(id: string): Promise<void> {
    this.#timers.delete(id);
    const { sessions, nameOf, isOnline, stayAwake, elsewhere } = this.#options;
    if (this.#isClosed) return;
    if (!sessions.find(id)) return stayAwake(id, undefined);
    const chat = sessions.withAgent(id);
    const doing = await elsewhere.doing(chat).catch(() => undefined);
    // Meanwhile the person may have removed it, or something changed: then it is looked at again anyway.
    if (this.#isClosed || this.#under.has(id) || this.#timers.has(id)) return;
    const { plan, keptBy } = chat;
    const { move } = chat.session;
    const isGone = !sessions.find(id) || !plan || !move;
    // Not when it goes on waiting: that would begin anew each time.
    if (isGone || keptBy || !doing) stayAwake(id, undefined);
    if (isGone) return;
    const computer = nameOf(plan.to);
    const waitFor = (why: string | undefined) => {
      if (move.why !== why) chat.setPlan(plan, { computer, why });
    };
    // Nothing in this chat changes when the other one is done and nobody had asked to hear of it.
    if (keptBy === "chats") this.#looksAgain(id, ELSEWHERE_MS);
    if (keptBy) return waitFor(keptBy === "work" ? undefined : KEPT[keptBy]);
    const waitsFor = (what: Doing) => {
      waitFor(KEPT[what]);
      stayAwake(id, what);
      this.#looksAgain(id, ELSEWHERE_MS);
    };
    if (doing) return waitsFor(doing);
    if (!isOnline(plan.to)) return waitFor(notConnected(computer));
    try {
      waitFor(undefined);
      if (!(await this.#brings(chat))) return;
      await this.move({ sessionId: id, ...(chat.plan ?? plan) });
    } catch (error) {
      if (this.#isClosed || !sessions.find(id)) return;
      if (error instanceof NotYet) return error.doing ? waitsFor(error.doing) : this.#looksAgain(id, SETTLE_MS);
      // What it said of the project last is no more than that.
      if (isOnline(plan.to)) chat.movesAfter(undefined);
      const change = isOnline(plan.to)
        ? { why: (error as Error).message, failed: true as const }
        : { why: notConnected(computer) };
      chat.setPlan(chat.plan ?? plan, { computer, ...change });
    }
  }

  /** Decided here, and not by what a page showed when it was pressed. */
  async moveBack(params: Params<"session/move_back">): Promise<Results["session/move_back"]> {
    const { sessionId } = params;
    const before = this.#goingBack.get(sessionId);
    if (before) return await before;
    const going = this.#moveBack(params);
    this.#goingBack.set(sessionId, going);
    try {
      return await going;
    } finally {
      this.#goingBack.delete(sessionId);
    }
  }

  async #moveBack({ sessionId, install }: Params<"session/move_back">): Promise<Results["session/move_back"]> {
    const chat = this.#options.sessions.withAgent(sessionId);
    if (chat.gone) return { is: "gone", chat: chat.gone.sessionId };
    const { wasOn: to, move } = chat.session;
    if (to === undefined) throw new Error("This chat was at no other computer yet");
    if (move && !move.failed) return { is: "waits" };
    const computer = this.#options.nameOf(to);
    if (!this.#options.isOnline(to)) throw new Error(notConnected(computer));
    const plan = { to, into: "back", install, asks: true } as const;
    try {
      const doing = chat.keptBy ?? (await this.#options.elsewhere.doing(chat));
      if (!doing) return { is: "gone", chat: (await this.move({ sessionId, ...plan })).id };
      // The person is still here to be asked.
      const looked = await this.#look(sessionId, to, undefined);
      const asks = this.#asksOf(chat, looked, await this.#staysOf(sessionId, looked.repository.top), computer);
      if (asks.length > 0) throw new Asks(asks);
    } catch (error) {
      if (error instanceof Asks) return { is: "asks" };
      if (!(error instanceof NotYet)) throw error;
    }
    if (this.#under.has(sessionId)) throw new Error("This chat is on its way already");
    chat.setPlan(plan, { computer });
    return { is: "waits" };
  }

  /** What the person has to say or to know first before it goes back, but for what they were told the last time. */
  #asksOf(chat: AgentSession, looked: Looked, stays: string[], computer: string): string[] {
    const { found, back, env, agent, name } = looked;
    if (!found) return [notFound(name, computer)];
    const { told } = chat;
    const why: string[] = [];
    if (!back || back.taken) why.push(WHY_NOT_BACK[back?.taken ?? "chat"].replace("%", computer));
    if (!found.agents.includes(agent)) {
      const called = this.#options.agents().find(({ id }) => id === agent)?.name ?? agent;
      why.push(`${called} is not on ${computer}. Choose another agent.`);
    }
    if (back)
      for (const one of env) if (told.env[one.path] !== envKey(one)) why.push(ENV_ASKS[one.is](one.path, computer));
    const known = new Set([...told.stays, IDLE_TERMINALS]);
    const news = stays.filter((one) => !known.has(one));
    if (news.length > 0) why.push(`This did not stay behind the last time: ${someOf(news).join(", ")}.`);
    return why;
  }

  async move(params: Params<"session/move"> & { asks?: true }): Promise<Session> {
    const { sessionId, to } = params;
    const leavingTo = this.#options.sessions.withAgent(sessionId).leavingNow?.to;
    const settled = await this.#settling.get(sessionId)?.catch((error: unknown) => {
      if (error instanceof HadArrived) throw error;
      return undefined;
    });
    if (settled && leavingTo === to) return settled;
    if (settled) throw new HadArrived(hadReached(this.#options.nameOf(leavingTo!)));
    if (this.#under.has(sessionId)) throw new Error("This chat is on its way already");
    this.#under.add(sessionId);
    this.#options.stayAwake(sessionId, "works");
    try {
      return await this.#move(params);
    } finally {
      this.#options.stayAwake(sessionId, undefined);
      this.#under.delete(sessionId);
    }
  }

  async places({ sessionId, to, near }: Params<"session/places">): Promise<Results["session/places"]> {
    const chat = this.#options.sessions.withAgent(sessionId);
    const looked = await this.#look(sessionId, to, near);
    const { found, repository, back, agent } = looked;
    if (!found) return null;
    const { top, within } = repository;
    const { copy, beside, taken } = found;
    const elsewhere = await this.#options.elsewhere.doing(chat);
    const stays = await this.#staysOf(sessionId, top);
    const isBack = to === chat.session.wasOn && near === undefined;
    const lock = lockKeyOf(top, within);
    return {
      copy,
      beside,
      taken,
      back: back && {
        ...{ chat: back.chat, folder: back.folder, taken: back.taken, agent },
        env: looked.env.map(({ path, is }) => ({ path, is })),
        installs: lock === back.lock ? undefined : installOf(top, within),
      },
      env: Object.keys(looked.hashes),
      installs: installOf(top, within),
      elsewhere,
      stays: someOf(stays),
      asks: isBack ? this.#asksOf(chat, looked, stays, this.#options.nameOf(to)) : [],
    };
  }

  /** What does not go along, but for what Git ignores: nobody expects that. */
  async #staysOf(sessionId: string, top: string): Promise<string[]> {
    return [...(await hiddenIn(top)), ...(await this.#options.sessions.staysOf(sessionId))];
  }

  async #look(sessionId: string, to: string, near: string | undefined) {
    const { session, twins } = this.#options.sessions.withAgent(sessionId);
    const { cwd, title, parentSessionId, noFolder } = session;
    if (parentSessionId !== undefined) throw new Error("This chat stays in its session: move that one");
    const repository = noFolder ? undefined : await repositoryOf(cwd);
    if (!repository) throw new Error("Only a chat in a Git repository can go on at another computer");
    const { top, main, roots } = repository;
    const name = basename(main);
    const hashes = hashesOf(top, await envFilesOf(top));
    const chats = Object.entries(twins).map(([chat, { move }]) => ({ chat, move }));
    const found = await this.#options.ask(to, MOVES_SINCE, "session/find_copy", {
      ...{ roots, commits: await commitsOf(top), name, inHome: inHome(main), title, near },
      ...{ chats: chats.slice(-MOST_CHATS).reverse(), env: Object.keys(hashes) },
    });
    const back = found?.back;
    const twin = back && twins[back.chat];
    if (back && !back.taken && !(twin && (await goesOnFrom(top, twin)))) back.taken = "branch";
    // Who gave it another agent here goes on with that one there too.
    const isSameAgent = twin?.agent === undefined || twin.agent === session.agent;
    const agent = (isSameAgent ? back?.agent : undefined) ?? session.agent ?? "";
    const env = back ? envDifferences(hashes, back.env, twin?.env) : [];
    return { repository, name, found, back, twin, hashes, env, agent };
  }

  async #move(params: Params<"session/move"> & { asks?: true }): Promise<Session> {
    const { sessionId, to, near, into, env = [], install } = params;
    const { sessions, store, name, nameOf, device, ask } = this.#options;
    const chat = sessions.withAgent(sessionId);
    // First: what was said in a terminal since is something that a chat which arrived there does not have.
    const unheard = await this.#mustRestElsewhere(chat);
    const arrived = await this.#asksWhetherArrived(chat, to);
    if (arrived) return arrived;
    chat.mustBeDone();
    const { seq } = chat.events;
    // Else it could go from here as one that only its agent has.
    chat.keep();
    const { cwd, title, icon, agent = "" } = chat.session;
    const looked = await this.#look(sessionId, to, near);
    const { repository, name: called, found, hashes } = looked;
    const { top, within } = repository;
    const computer = nameOf(to);
    if (!found) throw new Error(notFound(called, computer));
    if (found.has.length === 0)
      throw new Error(`${called} on ${computer} is too far behind. Push here and pull it there first.`);
    const stays = [...(await this.#staysOf(sessionId, top)), ...(unheard ? [UNHEARD] : [])];
    const asks = params.asks ? this.#asksOf(chat, looked, stays, computer) : [];
    if (asks.length > 0) throw new Asks(asks);
    const by = params.asks ? looked.agent : params.agent;
    const back = into === "back" ? looked.back : undefined;
    const twin = back && looked.twin;
    if (into === "back" && (!back || back.taken))
      throw new Error(WHY_NOT_BACK[back?.taken ?? "chat"].replace("%", computer));
    const wanted = env.map(({ path }) => path);
    // A new folder has none of them, and one that is there keeps its own.
    const differences = back ? looked.env : [];
    if (back)
      for (const { path, is } of env)
        if (differences.find((one) => one.path === path)?.is !== is)
          throw new Error(`${path} has changed since you chose, here or on ${computer}. Move the chat again.`);
    const kept = differences.filter(({ path }) => !wanted.includes(path));
    const { bundle, ref, state } = await pack(top, found.has);
    // The person may have gone on with it meanwhile, here or in a terminal: then the files are not those of its log.
    if (unheard) this.#mustRest(await this.#options.elsewhere.doing(chat));
    else await this.#mustRestElsewhere(chat);
    if (chat.events.seq !== seq) throw new NotYet("This chat has gone on meanwhile. Move it again.");
    const written = chat.leaving(twin?.seq);
    const files = store.filesToGive(sessionId, written, MOST_BYTES);
    const log = Bun.gzipSync(Buffer.from(written));
    if (log.length > MOST_BYTES) throw new Error("This chat is too long to go along");
    const envSent = envToGive(top, hashes, wanted, {
      over: Object.fromEntries(differences.map(({ path, there }) => [path, there])),
      was: twin?.env,
    });
    const inCommon = envSent.flatMap(({ path, hash, data, was }) => {
      const common = data === undefined ? was : hash;
      return common === undefined ? [] : [[path, common] as const];
    });
    const leaving = {
      ...{ ...state, move: crypto.randomUUID(), seq: chat.events.seq, to },
      env: Object.fromEntries(inCommon),
    };
    const envTold = back
      ? kept.map((one) => [one.path, envKey(one)] as const)
      : envSent.flatMap(({ path, hash, data }) =>
          data === undefined ? [[path, envKey({ here: hash, there: "-" })] as const] : [],
        );
    const left = [...someOf(stays), ...kept.flatMap(({ path, there }) => (there === "-" ? [] : [changesIn(path)]))];
    const given = {
      move: leaving.move,
      twins: chat.twinsToGive(twin?.seq).slice(-MOST_CHATS),
      from: { sessionId, computer: name(), device: device() ?? "" },
      ...{ env: envSent, install, left },
      ...{ title, agent, by, icon, files, ref, within, copy: found.copy, near, into },
      ...{ chat: back?.chat, known: twin?.move, state: { head: state.head, tree: state.tree } },
      config: chat.state.config as unknown as Record<string, unknown>[],
      log: Buffer.from(log).toString("base64"),
      named: { files: store.filesOf(sessionId), tops: [...new Set([top, topAsWritten(cwd, within)])] },
      bundle: bundle.toString("base64"),
    };
    chat.leaves(leaving, { stays, env: Object.fromEntries(envTold) } satisfies Told);
    try {
      const onSent: OnSent = (done, bytes) => this.#tellSent(sessionId, { done: rawOf(done), bytes: rawOf(bytes) });
      const taken = await ask(to, MOVES_SINCE, "session/take", given, onSent)
        .catch((error: unknown) => {
          if (!(error instanceof LostAnswer)) chat.leaves(undefined);
          throw error;
        })
        .finally(() => this.#tellSent(sessionId));
      await this.#hasLeft(chat, leaving, taken, !(await this.#isFolderAsItWas(chat, leaving)));
      return taken;
    } catch (error) {
      if (error instanceof LostAnswer) return await this.#findOut(chat, leaving);
      throw error;
    } finally {
      if (chat.leavingNow) this.#checkAgain(sessionId);
    }
  }

  /** Without `sent` it is on its way no more. */
  #tellSent(sessionId: string, sent?: Omit<MoveSent, "sessionId">): void {
    if (sent) this.#sent.set(sessionId, { sessionId, ...sent });
    else if (!this.#sent.delete(sessionId)) return;
    this.#options.onSent([...this.#sent.values()]);
  }

  /** On a slow line the person may have saved something meanwhile, which is not there then. */
  async #isFolderAsItWas(chat: AgentSession, leaving: Leaving): Promise<boolean> {
    const top = (await repositoryOf(chat.session.cwd).catch(() => undefined))?.top;
    const now = top === undefined ? undefined : await stateOf(top).catch(() => undefined);
    return now !== undefined && isSame(now, leaving);
  }

  #mustRest(doing: Doing | undefined): void {
    if (doing === "asks")
      throw new NotYet("Its agent waits for you in this chat in a terminal. Answer it first.", doing);
    if (doing) throw new NotYet("Its agent is at work in this chat in a terminal. Wait until it is done.", doing);
  }

  /** Gives whether something may have been said there that cannot be read. The chat goes all the same, and says so. */
  async #mustRestElsewhere(chat: AgentSession): Promise<boolean> {
    let doing: Doing | undefined;
    try {
      doing = await this.#options.elsewhere.catchUp(chat);
    } catch (error) {
      // Nothing at all of it is here: there would only be an empty one.
      if (chat.isUnread) throw error;
      console.warn(`What was said elsewhere in ${chat.session.id} does not go along:`, error);
      return true;
    }
    this.#mustRest(doing);
    return false;
  }

  /** What was said or `changed` here since is not there: then both are to be seen, as when it `stays`. */
  async #hasLeft(chat: AgentSession, leaving: Leaving, taken: Session, changed: boolean, stays = changed) {
    // Put away, its terminals would end, with what the person was told stays here.
    const runs = !stays && (await chat.runsInTerminals());
    const { to, ...known } = leaving;
    const twin = { ...known, computer: to };
    const isDone = chat.events.seq === twin.seq && chat.session.status === "idle";
    const pinned = chat.session.pinnedAt !== undefined;
    const computer = this.#options.nameOf(to);
    if (chat.plan) this.#options.onGone(chat.session.id, taken, computer, changed);
    const there = { sessionId: taken.id, title: taken.title, computer, ...(changed && { changed }) };
    chat.hasMoved(there, twin, isDone, isDone && runs);
    if (isDone && !stays && !runs && !this.#options.sessions.hasBusyChat(chat.session.id))
      this.#options.sessions.archive(chat.session.id, true);
    // The pin goes along, also off a chat that goes back. Asked for by itself, which computers of before know too.
    if (pinned !== (taken.pinnedAt !== undefined))
      await this.#options.ask(to, PINS_SINCE, "session/pin", { sessionId: taken.id, pinned }).catch(() => {});
  }

  async #findOut(chat: AgentSession, leaving: Leaving): Promise<Session> {
    const { ask, nameOf } = this.#options;
    const computer = nameOf(leaving.to);
    for (const ms of ASKS_AGAIN_MS) {
      await Bun.sleep(ms);
      const taken = await ask(leaving.to, MOVES_SINCE, "session/taken", { move: leaving.move }).catch(() => undefined);
      if (taken === undefined) continue;
      if (taken) {
        await this.#hasLeft(chat, leaving, taken, !(await this.#isFolderAsItWas(chat, leaving)));
        return taken;
      }
      chat.leaves(undefined);
      throw new Error(`The connection was lost before ${computer} had this chat. Move it again.`);
    }
    throw new Error(
      `The connection to ${computer} was lost. This chat may have arrived there: wait until it is back before you go on here.`,
    );
  }

  /** The peer can stay online through a lost reply. Query the receipt, never resend the move. */
  #checkAgain(id: string): void {
    if (this.#isClosed || this.#checks.has(id)) return;
    this.#checks.set(
      id,
      setTimeout(() => {
        this.#checks.delete(id);
        this.#settle(id);
      }, 15_000).unref(),
    );
  }

  /** As soon as the computer it was given to is back: the person may not come here again, and go on at both. */
  #settle(id: string): void {
    const { sessions, isOnline } = this.#options;
    if (this.#isClosed || this.#under.has(id) || this.#settling.has(id)) return;
    const chat = sessions.list().some((one) => one.id === id && one.agent) ? sessions.withAgent(id) : undefined;
    const to = chat?.leavingNow?.to;
    if (!chat || to === undefined || chat.session.status !== "idle" || !isOnline(to)) return;
    const settling = this.#asksWhetherArrived(chat, to);
    this.#settling.set(id, settling);
    settling
      .catch(() => {
        if (chat.leavingNow) this.#checkAgain(id);
      })
      .finally(() => this.#settling.delete(id));
  }

  /**
   * It was given to a computer that never answered. If it did arrive, that is the chat it goes on as, and there is not to
   * be a second one. Undefined when it can be given away as if nothing had been.
   */
  async #asksWhetherArrived(chat: AgentSession, to: string): Promise<Session | undefined> {
    const { leavingNow: leaving } = chat;
    if (!leaving) return undefined;
    const { ask, nameOf } = this.#options;
    // An unreachable destination is not evidence that it did not receive the chat.
    const taken = await ask(leaving.to, MOVES_SINCE, "session/taken", { move: leaving.move });
    if (!taken) {
      chat.leaves(undefined);
      return undefined;
    }
    const isFolderSame = await this.#isFolderAsItWas(chat, leaving);
    const isWanted = chat.events.seq === leaving.seq && isFolderSame && leaving.to === to;
    await this.#hasLeft(chat, leaving, taken, !isFolderSame, !isWanted);
    if (isWanted) return taken;
    throw new HadArrived(hadReached(nameOf(leaving.to)));
  }

  async findCopy(asked: Params<"session/find_copy">): Promise<Results["session/find_copy"]> {
    const { roots, commits, name, inHome: way, title, near, chats, env } = asked;
    const { sessions } = this.#options;
    const agents = this.#options.agents().map(({ id }) => id);
    if (agents.length === 0) throw new Error("There is no coding agent on that computer. Install one there first.");
    const chosen = near === undefined ? undefined : await repositoryOf(near);
    const isCopy = chosen?.roots.some((root) => roots.includes(root)) === true;
    const copy = isCopy ? chosen.top : await findRepository({ roots, fromHome: way, name }, sessions.foldersUsed());
    if (copy === undefined) return null;
    const { folder } = await freeName(copy, slugOf(title), await underOf(copy, near));
    const taken = this.#hasWork(copy) ? "work" : (await isClean(copy)) ? undefined : "changes";
    const back = await this.#backTo(chats);
    return {
      ...{ copy, beside: plainPath(folder), taken, has: await known(copy, commits), agents },
      back: back && {
        ...{ chat: back.chat.session.id, folder: plainPath(back.top), taken: back.taken },
        agent: back.chat.session.agent!,
        ...{ env: hashesOf(back.top, env), lock: lockKeyOf(back.top, back.within) },
      },
    };
  }

  /** The first of these chats that is still here with its folder and had a part in that move. */
  async #backTo(chats: Params<"session/find_copy">["chats"]) {
    const { sessions } = this.#options;
    const isHere = new Set(sessions.list().flatMap(({ id, agent }) => (agent === undefined ? [] : [id])));
    for (const { chat: id, move } of chats) {
      if (!isHere.has(id)) continue;
      const chat = sessions.withAgent(id);
      const twin = Object.values(chat.twins).find(isOwn(move));
      const repository = twin && (await repositoryOf(chat.session.cwd));
      if (!repository) continue;
      const { top, within } = repository;
      const written = topAsWritten(chat.session.cwd, within);
      // First: what was said in a terminal here is in its log after that.
      const doing = await this.#options.elsewhere.catchUp(chat).catch(() => "unread" as const);
      const isAtWork =
        doing === "works" ||
        doing === "asks" ||
        chat.keptBy !== undefined ||
        this.#under.has(id) ||
        this.#hasWork(top) ||
        this.#hasWork(written);
      const isAsItWas = async () =>
        isSame(await stateOf(top).catch(() => ({ ...twin, tree: "" })), twin) && !(await hasStagedApart(top));
      const isKept = isAtWork ? "work" : doing;
      const taken = chat.hasGoneOn(twin) ? "chat" : (isKept ?? ((await isAsItWas()) ? undefined : "changes"));
      return { chat, twin, top, within, written, taken } as const;
    }
    return undefined;
  }

  /** Whether an agent works in it now, that would have other files from one moment to the next. */
  #hasWork(copy: string): boolean {
    const at = this.#options.sessions.list().filter((session) => session.agent !== undefined && isBusy(session));
    return at.some(({ cwd }) => cwd === copy || cwd.startsWith(`${copy}/`));
  }

  async take(params: Params<"session/take">): Promise<Session> {
    // A repeated transfer can race the original one or follow a lost receipt after a restart.
    const existing = this.#taking.get(params.move);
    if (existing) return existing;
    const taking = this.#lastTaken.then(() => this.#arrival(params.move) ?? this.#take(params));
    this.#lastTaken = taking.catch(() => {});
    this.#taking.set(params.move, taking);
    try {
      return await taking;
    } finally {
      this.#taking.delete(params.move);
    }
  }

  async taken(move: string): Promise<Session | null> {
    const taking = await this.#taking.get(move)?.catch(() => undefined);
    return taking ?? this.#arrival(move);
  }

  #arrival(move: string): Session | null {
    const { sessions } = this.#options;
    const all = sessions.list().filter(({ agent }) => agent !== undefined);
    return all.find(({ id }) => sessions.withAgent(id).hasArrivedBy(move)) ?? null;
  }

  async #take(params: Params<"session/take">): Promise<Session> {
    const { ref, title, copy, near, into, within, state } = params;
    if (into === "copy" && this.#hasWork(copy)) throw new Error("An agent is at work in this folder");
    // Before anything is made: a log that cannot be read fails here.
    const log = Buffer.from(Bun.gunzipSync(Buffer.from(params.log, "base64"))).toString();
    const packed = { bundle: Buffer.from(params.bundle, "base64"), ref };
    if (into === "back") return await this.#takeBack(params, packed, log);
    const under = into === "copy" ? undefined : await underOf(copy, near);
    const { folder, undo } = await unpack(copy, { ...packed, title, under });
    try {
      const cwd = join(folder, within);
      const isThere = !relative(folder, cwd).startsWith("..") && existsSync(cwd);
      const now = await stateHere(folder, state);
      const { left } = await leftOf(folder, params);
      const taken = this.#options.sessions.take(params, {
        cwd: isThere ? plainPath(cwd).replace(/\/$/, "") : folder,
        ...{ top: folder, log, left },
      });
      this.#remember(taken.id, params, folder, now);
      if (params.install) this.#install(taken.id, folder, isThere ? within : "");
      return this.#options.sessions.withAgent(taken.id).session;
    } catch (error) {
      await undo();
      throw error;
    }
  }

  async #takeBack(params: Params<"session/take">, packed: { bundle: Buffer; ref: string }, log: string) {
    const { chat: id, known: move, state } = params;
    const back = id !== undefined && move !== undefined ? await this.#backTo([{ chat: id, move }]) : undefined;
    if (!back || back.taken) throw new Error(WHY_NOT_BACK[back?.taken ?? "chat"].replace("%", this.#options.name()));
    const { chat, twin, top, within, written } = back;
    mustBeAsAsked(top, params.env);
    const lock = lockKeyOf(top, within);
    const { undo } = await layBack(top, twin, packed);
    let undoEnv = () => {};
    try {
      const now = await stateHere(top, state);
      if ((await this.#options.elsewhere.catchUp(chat)) || chat.hasGoneOn(twin))
        throw new Error(WHY_NOT_BACK.chat.replace("%", this.#options.name()));
      const laid = await leftOf(top, params);
      undoEnv = laid.undo;
      const { left } = laid;
      const { seq } = chat.events;
      const taken = this.#options.sessions.takeBack(chat.session.id, params, { top: written, log, left });
      this.#remember(taken.id, params, top, now, seq);
      if (params.install && lockKeyOf(top, within) !== lock) this.#install(taken.id, top, within);
      return chat.session;
    } catch (error) {
      undoEnv();
      await undo();
      throw error;
    }
  }

  /** In a terminal beside the chat, for the person to see how it goes. */
  #install(id: string, top: string, within: string): void {
    const command = installOf(top, within);
    if (command === undefined) return;
    const putBack = keepLock(top, within);
    const work = async () => {
      const [wants, isAlone] = await Promise.all([wantsOf(top), this.#options.sessions.withAgent(id).install(command)]);
      // Else the lock file may be as somebody wants it now.
      if (isAlone && (await wantsOf(top)) === wants) putBack();
    };
    void work().catch(() => {});
  }

  /** So that it can go back from here to where it was, and come again. `after`: the entry behind which its log went. */
  #remember(id: string, given: Params<"session/take">, top: string, state: FolderState | undefined, after = 0): void {
    const { move, from, twins } = given;
    const chat = this.#options.sessions.withAgent(id);
    if (!state) return chat.arrived(move, undefined);
    const { branch } = state;
    const others = twins.filter((one) => one.chat !== id);
    chat.arrived(move, {
      ...Object.fromEntries(others.map(({ chat, seq, ...known }) => [chat, { ...known, seq: after + seq, branch }])),
      [from.sessionId]: {
        ...{ ...state, move, seq: chat.events.seq },
        ...{ computer: from.device || undefined, env: envInCommon(top, given.env) },
      },
    });
  }
}

/** Lays out the env files, and gives what did not come along. */
async function leftOf(top: string, { env, left }: Params<"session/take">): Promise<Awaited<ReturnType<typeof putEnv>>> {
  const pointers = someOf((await pointersIn(top)).map((path) => `${path} (${LFS})`));
  const put = await putEnv(top, env);
  return { left: [...put.left, ...pointers, ...left], undo: put.undo };
}

function someOf(all: string[]): string[] {
  const more = all.length - MOST_NAMED;
  return more > 1 ? [...all.slice(0, MOST_NAMED), `${more} more like these`] : all;
}

const notFound = (name: string, computer: string) =>
  `${name} was not found on ${computer}. Clone it there first, or choose its folder.`;
const whyNotThere = ({ why, project }: Setup, computer: string) =>
  why?.kind === "git"
    ? `There is no Git on ${computer}.`
    : why?.kind === "room"
      ? `There is not enough room for ${project} on ${computer}.`
      : why?.kind === "other"
        ? why.words
        : `${project} is not on ${computer} yet.`;
const hadReached = (computer: string) =>
  `This chat had reached ${computer} before the connection was lost. Go on there, or move it again.`;
const notConnected = (computer: string) => `${computer} is not connected now`;

const isOwn =
  (move: string) =>
  (twin: Twin): twin is Required<Twin> =>
    twin.move === move && twin.tree !== undefined;

/**
 * How a folder is that was just laid out. Undefined when it is not as it was sent, such as where Git ignores other files:
 * these would be taken for deleted when the chat goes back.
 */
async function stateHere(top: string, sent: Pick<FolderState, "head" | "tree">): Promise<FolderState | undefined> {
  const now = await stateOf(top).catch(() => undefined);
  return now?.head === sent.head && now.tree === sent.tree ? now : undefined;
}

/** Where a new folder comes: beside the repository, or in the folder the person chose, if that is in no copy of it. */
async function underOf(copy: string, near: string | undefined): Promise<string> {
  const main = (await repositoryOf(copy))?.main ?? copy;
  const isIn = near !== undefined && (await repositoryOf(near))?.main === main;
  return near === undefined || isIn ? dirname(main) : near;
}

/** Git says where a folder really is. The log has it as the person chose it, which may be by a link. */
function topAsWritten(cwd: string, within: string): string {
  const end = `/${within.replace(/\/$/, "")}`;
  return within && cwd.endsWith(end) ? cwd.slice(0, -end.length) : cwd;
}
