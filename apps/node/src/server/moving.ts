import { MOVES_SINCE, type Method, type Params, type Results, type Session } from "@veynode/protocol";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative } from "node:path";

import { isBusy } from "../acp/base-session";
import type { Sessions } from "../acp/sessions";
import { plainPath } from "../programs";
import type { SessionStore } from "../store/session-store";
import {
  commitsOf,
  findRepository,
  freeName,
  isClean,
  known,
  MOST_BYTES,
  pack,
  repositoryOf,
  sameInHome,
  slugOf,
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
    return found && { copy: found.copy, beside: found.beside, taken: found.taken };
  }

  async #look(sessionId: string, to: string, near: string | undefined) {
    const { cwd, title, parentSessionId, noFolder } = this.#options.sessions.withAgent(sessionId).session;
    if (parentSessionId !== undefined) throw new Error("A side chat goes with the chat it belongs to");
    const repository = noFolder ? undefined : await repositoryOf(cwd);
    if (!repository) throw new Error("Only a chat in a Git repository can go on at another computer");
    const { top, main, roots } = repository;
    const name = basename(main);
    const asked = { roots, commits: await commitsOf(top), name, inHome: inHome(main), title, near };
    return { repository, name, found: await this.#options.ask(to, MOVES_SINCE, "session/find_copy", asked) };
  }

  async #move({ sessionId, to, near, inCopy, agent: by }: Params<"session/move">): Promise<Session> {
    const { sessions, store, name, nameOf, ask } = this.#options;
    const chat = sessions.withAgent(sessionId);
    chat.leaving();
    const { cwd, title, icon, agent = "" } = chat.session;
    const { repository, name: called, found } = await this.#look(sessionId, to, near);
    const { top, within } = repository;
    const computer = nameOf(to);
    if (!found) throw new Error(`${called} was not found on ${computer}. Clone it there first, or choose its folder.`);
    if (found.has.length === 0)
      throw new Error(`${called} on ${computer} is too far behind. Push here and pull it there first.`);
    const files = store.filesToGive(sessionId, MOST_BYTES);
    const { bundle, ref } = await pack(top, found.has);
    // The person may have gone on with it meanwhile.
    const written = chat.leaving();
    const log = Bun.gzipSync(Buffer.from(written));
    if (log.length > MOST_BYTES) throw new Error("This chat is too long to go along");
    const seq = chat.events.seq;
    const taken = await ask(to, MOVES_SINCE, "session/take", {
      from: { sessionId, computer: name() },
      ...{ title, agent, by, icon, files, ref, within, copy: found.copy, near, inCopy },
      config: chat.state.config as unknown as Record<string, unknown>[],
      log: Buffer.from(log).toString("base64"),
      named: { files: store.filesOf(sessionId), tops: [...new Set([top, topAsWritten(cwd, within)])] },
      bundle: bundle.toString("base64"),
    });
    // What was said here since is not there: then both are to be seen.
    const isDone = chat.events.seq === seq && chat.session.status === "idle";
    chat.hasMoved({ sessionId: taken.id, title: taken.title, computer });
    if (isDone) sessions.archive(sessionId, true);
    return taken;
  }

  async findCopy(asked: Params<"session/find_copy">): Promise<Results["session/find_copy"]> {
    const { roots, commits, name, inHome: way, title, near } = asked;
    const { sessions, hasAgents } = this.#options;
    if (!hasAgents()) throw new Error("There is no coding agent on that computer. Install one there first.");
    const chosen = near === undefined ? undefined : await repositoryOf(near);
    const isCopy = chosen?.roots.some((root) => roots.includes(root)) === true;
    const folders = sessions.list().flatMap(({ cwd, noFolder }) => (noFolder ? [] : [cwd]));
    const copy = isCopy ? chosen.top : await findRepository([...sameInHome(way), ...folders], roots, name);
    if (copy === undefined) return null;
    const { folder } = await freeName(copy, slugOf(title), await underOf(copy, near));
    const taken = this.#hasWork(copy) ? "work" : (await isClean(copy)) ? undefined : "changes";
    return { copy, beside: plainPath(folder), taken, has: await known(copy, commits) };
  }

  /** Whether an agent works in it now, that would have other files from one moment to the next. */
  #hasWork(copy: string): boolean {
    const at = this.#options.sessions.list().filter((session) => session.agent !== undefined && isBusy(session));
    return at.some(({ cwd }) => cwd === copy || cwd.startsWith(`${copy}/`));
  }

  async take(params: Params<"session/take">): Promise<Session> {
    const { bundle, ref, title, copy, near, inCopy, within } = params;
    if (inCopy && this.#hasWork(copy)) throw new Error("An agent is at work in this folder");
    // Before anything is made: a log that cannot be read fails here.
    const log = Buffer.from(Bun.gunzipSync(Buffer.from(params.log, "base64"))).toString();
    const under = inCopy ? undefined : await underOf(copy, near);
    const { folder, undo } = await unpack(copy, { bundle: Buffer.from(bundle, "base64"), ref, title, under });
    try {
      const cwd = join(folder, within);
      const isThere = !relative(folder, cwd).startsWith("..") && existsSync(cwd);
      return this.#options.sessions.take(params, {
        cwd: isThere ? plainPath(cwd).replace(/\/$/, "") : folder,
        ...{ top: folder, log },
      });
    } catch (error) {
      await undo();
      throw error;
    }
  }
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
