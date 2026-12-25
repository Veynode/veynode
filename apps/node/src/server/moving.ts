import { MOVES_SINCE, type Method, type Params, type PlacesThere, type Results, type Session } from "@veynode/protocol";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative } from "node:path";

import { isBusy } from "../acp/base-session";
import type { Sessions } from "../acp/sessions";
import { plainPath } from "../programs";
import type { SessionStore } from "../store/session-store";
import {
  commitsOf,
  type FolderState,
  findRepository,
  freeName,
  goesOnFrom,
  isClean,
  isSame,
  known,
  layBack,
  MOST_BYTES,
  pack,
  repositoryOf,
  sameInHome,
  slugOf,
  stateOf,
  unpack,
} from "./moving-git";

type Options = {
  sessions: Sessions;
  store: SessionStore;
  /** What this computer is called. */
  name: () => string;
  nameOf: (computer: string) => string;
  /** Whether a chat can have an agent here. */
  hasAgents: () => boolean;
  ask: <M extends Method>(computer: string, since: number, method: M, params: Params<M>) => Promise<Results[M]>;
};

/** Of `session/find_copy`. */
const MOST_CHATS = 50;
/** `%`: the computer it was to go back to. */
const WHY_NOT_BACK = {
  chat: "The chat it was on % is gone, or has gone on there. Choose a new folder.",
  work: "An agent is at work in its folder on %. Wait until it is done, or choose a new folder.",
  changes: "Its folder on % has changed since. Choose a new folder.",
  branch: "It is on another branch here than when it came, or that has lost commits. Choose a new folder.",
} satisfies Record<NonNullable<NonNullable<PlacesThere["back"]>["taken"]>, string>;

/** Undefined for what is not in the home folder. */
function inHome(path: string): string | undefined {
  const way = relative(homedir(), path);
  return way === "" || way.startsWith("..") || way === path ? undefined : plainPath(way);
}

/**
 * Has a chat go on at another computer. The nodes do it between them, so it does not end with the page that asked for it.
 * Here nothing changes until the other one has all of it, and then the chat is only archived.
 */
export class Moving {
  readonly #options: Options;
  readonly #under = new Set<string>();

  constructor(options: Options) {
    this.#options = options;
  }

  async move(params: Params<"session/move">): Promise<Session> {
    const { sessionId } = params;
    if (this.#under.has(sessionId)) throw new Error("This chat is on its way already");
    this.#under.add(sessionId);
    try {
      return await this.#move(params);
    } finally {
      this.#under.delete(sessionId);
    }
  }

  async places({ sessionId, to, near }: Params<"session/places">): Promise<Results["session/places"]> {
    const { found } = await this.#look(sessionId, to, near);
    return found && { copy: found.copy, beside: found.beside, taken: found.taken, back: found.back };
  }

  async #look(sessionId: string, to: string, near: string | undefined) {
    const { session, twins } = this.#options.sessions.withAgent(sessionId);
    const { cwd, title, parentSessionId, noFolder } = session;
    if (parentSessionId !== undefined) throw new Error("A side chat goes with the chat it belongs to");
    const repository = noFolder ? undefined : await repositoryOf(cwd);
    if (!repository) throw new Error("Only a chat in a Git repository can go on at another computer");
    const { top, main, roots } = repository;
    const name = basename(main);
    const chats = Object.keys(twins).slice(-MOST_CHATS).reverse();
    const found = await this.#options.ask(to, MOVES_SINCE, "session/find_copy", {
      ...{ roots, commits: await commitsOf(top), name, inHome: inHome(main), title, near },
      ...{ chats, from: sessionId },
    });
    const back = found?.back;
    const twin = back && twins[back.chat];
    if (back && !back.taken && !(twin && (await goesOnFrom(top, twin)))) back.taken = "branch";
    return { repository, name, found, twin };
  }

  async #move({ sessionId, to, near, into, agent: by }: Params<"session/move">): Promise<Session> {
    const { sessions, store, name, nameOf, ask } = this.#options;
    const chat = sessions.withAgent(sessionId);
    chat.mustBeDone();
    const { cwd, title, icon, agent = "" } = chat.session;
    const { repository, name: called, found, twin } = await this.#look(sessionId, to, near);
    const { top, within } = repository;
    const computer = nameOf(to);
    if (!found) throw new Error(`${called} was not found on ${computer}. Clone it there first, or choose its folder.`);
    if (found.has.length === 0)
      throw new Error(`${called} on ${computer} is too far behind. Push here and pull it there first.`);
    const back = into === "back" ? found.back : undefined;
    if (into === "back" && (!back || back.taken))
      throw new Error(WHY_NOT_BACK[back?.taken ?? "chat"].replace("%", computer));
    const { bundle, ref, state } = await pack(top, found.has);
    // The person may have gone on with it meanwhile.
    const written = chat.leaving(back && twin?.seq);
    const files = store.filesToGive(sessionId, written, MOST_BYTES);
    const log = Bun.gzipSync(Buffer.from(written));
    if (log.length > MOST_BYTES) throw new Error("This chat is too long to go along");
    const seq = chat.events.seq;
    const taken = await ask(to, MOVES_SINCE, "session/take", {
      from: { sessionId, computer: name() },
      ...{ title, agent, by, icon, files, ref, within, copy: found.copy, near, into },
      ...{ chat: back?.chat, state: { head: state.head, tree: state.tree } },
      config: chat.state.config as unknown as Record<string, unknown>[],
      log: Buffer.from(log).toString("base64"),
      named: { files: store.filesOf(sessionId), tops: [...new Set([top, topAsWritten(cwd, within)])] },
      bundle: bundle.toString("base64"),
    });
    // What was said here since is not there: then both are to be seen.
    const isDone = chat.events.seq === seq && chat.session.status === "idle";
    chat.hasMoved({ sessionId: taken.id, title: taken.title, computer });
    chat.setTwin(taken.id, { ...state, seq: isDone ? chat.events.seq : seq });
    if (isDone) sessions.archive(sessionId, true);
    return taken;
  }

  async findCopy(asked: Params<"session/find_copy">): Promise<Results["session/find_copy"]> {
    const { roots, commits, name, inHome: way, title, near, chats, from } = asked;
    const { sessions, hasAgents } = this.#options;
    if (!hasAgents()) throw new Error("There is no coding agent on that computer. Install one there first.");
    const chosen = near === undefined ? undefined : await repositoryOf(near);
    const isCopy = chosen?.roots.some((root) => roots.includes(root)) === true;
    const folders = sessions.list().flatMap(({ cwd, noFolder }) => (noFolder ? [] : [cwd]));
    const copy = isCopy ? chosen.top : await findRepository([...sameInHome(way), ...folders], roots, name);
    if (copy === undefined) return null;
    const { folder } = await freeName(copy, slugOf(title), await underOf(copy, near));
    const taken = this.#hasWork(copy) ? "work" : (await isClean(copy)) ? undefined : "changes";
    const back = await this.#backTo(chats, from);
    return {
      ...{ copy, beside: plainPath(folder), taken, has: await known(copy, commits) },
      back: back && { chat: back.chat.session.id, folder: plainPath(back.top), taken: back.taken },
    };
  }

  /** The first of these chats that is still here with its folder and was the one that now asks, `from`. */
  async #backTo(chats: string[], from: string) {
    const { sessions } = this.#options;
    const isHere = new Set(sessions.list().flatMap(({ id, agent }) => (agent === undefined ? [] : [id])));
    for (const id of chats) {
      if (!isHere.has(id)) continue;
      const chat = sessions.withAgent(id);
      const twin = chat.twins[from];
      const repository = twin && (await repositoryOf(chat.session.cwd));
      if (!repository) continue;
      const { top, within } = repository;
      const written = topAsWritten(chat.session.cwd, within);
      const isAtWork = this.#under.has(id) || this.#hasWork(top) || this.#hasWork(written);
      const isAsItWas = async () => isSame(await stateOf(top).catch(() => ({ ...twin, tree: "" })), twin);
      const taken = chat.hasGoneOn(twin) ? "chat" : isAtWork ? "work" : (await isAsItWas()) ? undefined : "changes";
      return { chat, twin, top, written, taken } as const;
    }
    return undefined;
  }

  /** Whether an agent works in it now, that would have other files from one moment to the next. */
  #hasWork(copy: string): boolean {
    const at = this.#options.sessions.list().filter((session) => session.agent !== undefined && isBusy(session));
    return at.some(({ cwd }) => cwd === copy || cwd.startsWith(`${copy}/`));
  }

  async take(params: Params<"session/take">): Promise<Session> {
    const { from, ref, title, copy, near, into, within, state } = params;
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
      const taken = this.#options.sessions.take(params, {
        cwd: isThere ? plainPath(cwd).replace(/\/$/, "") : folder,
        ...{ top: folder, log },
      });
      this.#remember(taken.id, from.sessionId, now);
      return taken;
    } catch (error) {
      await undo();
      throw error;
    }
  }

  async #takeBack(params: Params<"session/take">, packed: { bundle: Buffer; ref: string }, log: string) {
    const { from, chat: id, state } = params;
    const back = id === undefined ? undefined : await this.#backTo([id], from.sessionId);
    if (!back || back.taken) throw new Error(WHY_NOT_BACK[back?.taken ?? "chat"].replace("%", this.#options.name()));
    const { chat, twin, top, written } = back;
    const { undo } = await layBack(top, twin, packed);
    try {
      const now = await stateHere(top, state);
      if (chat.hasGoneOn(twin)) throw new Error(WHY_NOT_BACK.chat.replace("%", this.#options.name()));
      const taken = this.#options.sessions.takeBack(chat.session.id, params, { top: written, log });
      this.#remember(taken.id, from.sessionId, now);
      return taken;
    } catch (error) {
      await undo();
      throw error;
    }
  }

  /** So that it can go back from here, and come again. */
  #remember(id: string, twin: string, state: FolderState | undefined): void {
    const chat = this.#options.sessions.withAgent(id);
    if (state) chat.setTwin(twin, { ...state, seq: chat.events.seq });
  }
}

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
