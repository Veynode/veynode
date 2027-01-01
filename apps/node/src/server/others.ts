import type { Stream } from "@veynode/link";
import {
  type Agent,
  APPS_SINCE,
  BROWSES_SINCE,
  COMMANDS_SINCE,
  type Computer,
  type DiskCopy,
  distinctNames,
  isOpenToAgents,
  type McpServerInfo,
  type Method,
  type NodeMessage,
  type Params,
  readFrame,
  type Results,
  SERVERS_ELSEWHERE_SINCE,
  speaksWith,
} from "@veynode/protocol";

import { ANSWER_MS } from "../mcp/consent";
import type { Offers, OtherComputer } from "../mcp/other-computer";

type Options = {
  computers: () => Computer[];
  /** A way to that one's node, as a page has it. */
  open: (id: string) => Stream;
  /** The person at one of them ended what the agent of a session here does there. */
  onStopped: (sessionId: string) => void;
};

/**
 * A line ends when no agent here has asked anything over it for so long. With it ends what an agent has there, so it
 * is longer than the minute after which an unused screen is free again. An MCP server there may keep something for an
 * agent for as long as that runs, and so does its line.
 */
const REST_MS = 90_000;
/** So long an agent waits to hear whether it may use the apps there. */
const LOOK_MS = 10_000;
/** What a computer has is not asked for again before that, nor is a line opened for it. */
const SAME_MS = 30_000;
/** So long a message waits for that. */
const OFFERS_MS = 3_000;
const NOT_CONNECTED = "is not connected now";
const OTHER_VERSION = "has another version of Veynode, and one of the two has to be updated";

/** So often it is said how much of something long has left. What is gone before that needs no word. */
const TELLS_MS = 500;

/** Hears how many bytes of a request have left, of how many. */
export type OnSent = (done: number, bytes: number) => void;

/** The line broke after something was asked: nobody here knows whether it was done. */
export class LostAnswer extends Error {}
/** That computer heard it and said no: to ask again is of no use. */
export class Refused extends Error {}

/**
 * The other computers, for the agents of this one. One is called when an agent wants something there, and not before: a
 * connection that is always open would keep the relay awake for nothing. On its line this node is what a page is.
 */
export class Others {
  readonly #options: Options;
  readonly #lines = new Map<string, Line>();
  /** Those whose last line broke. They may not have noticed yet, and go on with what an agent here wanted. */
  readonly #lost = new Set<string>();
  /** What each said last that it has, and when. */
  readonly #offers = new Map<string, Omit<Offers, "isOld"> & { at: number }>();
  /** When each was asked for that last. */
  readonly #asked = new Map<string, { at: number; done: Promise<void> }>();

  constructor(options: Options) {
    this.#options = options;
  }

  /** `own`: the name of this one, which none of them has here. */
  all(own: string): OtherComputer[] {
    const computers = this.#options.computers();
    const [, ...names] = distinctNames([{ id: undefined, name: own }, ...computers]);
    return computers.map(({ id, online }, i) => {
      const name = names[i]!;
      /** Its line, once it is known that it has requests for its MCP servers. */
      const toServers = async (): Promise<Line> => {
        const line = online ? this.#line(id) : undefined;
        const why = line ? await line.lookForServers() : NOT_CONNECTED;
        if (!line || why !== undefined) throw new Error(`${name} ${why}`);
        return line;
      };
      return {
        id,
        name,
        global: () => this.#lines.get(id)?.global,
        look: async () => (online ? await this.#line(id).look() : NOT_CONNECTED),
        offers: () => {
          const known = this.#offers.get(id);
          if (!known) return undefined;
          const { apps, at } = known;
          // Of these it tells by itself while there is a line.
          const servers = this.#lines.get(id)?.openServers ?? known.servers;
          return { apps, servers, isOld: !online || Date.now() - at > SAME_MS };
        },
        askOffers: async () => {
          if (online) await this.#askOffers(id);
        },
        run: async (params) => {
          if (!online) throw new Error(`${name} ${NOT_CONNECTED}`);
          return await this.#line(id).ask("computer_use/run", params);
        },
        system: {
          missing: async () => (await this.#line(id).ask("computer_use/status", {})).missing,
          open: async ([permission]) => {
            if (permission) await this.#line(id).ask("computer_use/settings", { permission });
          },
        },
        release: (params) => {
          if (online && (this.#lines.has(id) || this.#lost.has(id)))
            this.#line(id)
              .ask("computer_use/release", params)
              .catch(() => {});
        },
        servers: async () => (await toServers()).servers,
        openServer: async (name, id) => void (await (await toServers()).ask("server/share", { name, on: true, id })),
        askServer: async (method, params) => await (await toServers()).ask(method, params),
        callServer: async (params, signal) => {
          const line = await toServers();
          signal?.throwIfAborted();
          if (params.by === "agent") {
            line.users.add(params.sessionId);
            line.atWork.add(params.sessionId);
          }
          const call = crypto.randomUUID();
          const stop = () => void line.ask("server/cancel", { call }).catch(() => {});
          return await untilAborted(line.ask("server/call", { ...params, call }), signal, stop);
        },
        rest: (sessionId) => {
          const line = this.#lines.get(id);
          if (line?.atWork.delete(sessionId)) line.ask("server/rest", { sessionId }).catch(() => {});
        },
        commands: {
          isOpen: async () => (await this.#lineTo(id, COMMANDS_SINCE)).runsCommands,
          open: async () => void (await this.ask(id, COMMANDS_SINCE, "config/set", { remoteCommands: true })),
          of: (sessionId) => ({
            start: async (command, folder, signal) => {
              const line = await this.#lineTo(id, COMMANDS_SINCE);
              signal?.throwIfAborted();
              return await line.ask("command/start", { sessionId, command, ...(folder && { folder }) });
            },
            use: async (terminal, typing, { signal, ms = ANSWER_MS } = {}) => {
              const line = await this.#lineTo(id, COMMANDS_SINCE);
              const call = crypto.randomUUID();
              // It is over once that one says so, with Ctrl+C pressed there.
              const stop = () => void line.ask("command/cancel", { call }).catch(() => {});
              const said = line.ask("command/use", { sessionId, terminal, ...typing, ms, call });
              if (signal?.aborted) stop();
              return await untilAborted(said, signal, stop);
            },
          }),
          end: (sessionId, terminal) =>
            void this.ask(id, COMMANDS_SINCE, "command/end", { sessionId, terminal }).catch(() => {}),
        },
        chats: {
          agents: async () => (await this.#lineTo(id, COMMANDS_SINCE)).agents,
          begin: async (params) => (await this.#askSurely(id, "chat/begin", params)).chat,
          send: async (params) => (await this.#askSurely(id, "chat/send", params)).status,
          outcome: async (params) => {
            const line = await this.#lineTo(id, COMMANDS_SINCE);
            try {
              return await line.ask("chat/outcome", params);
            } catch (error) {
              if (error instanceof Refused) return { gone: error.message };
              throw error;
            }
          },
          stop: (params) => void this.ask(id, COMMANDS_SINCE, "chat/stop", params).catch(() => {}),
        },
        files: {
          home: async () => {
            const places = await this.ask(id, BROWSES_SINCE, "disk/places", {});
            return places!.home;
          },
          get: (copy) => this.ask(id, BROWSES_SINCE, "disk/copy", copy),
          copy: async (copy) => (await this.#lineTo(id, BROWSES_SINCE)).copies.get(copy),
          stop: async (copy) => void (await this.ask(id, BROWSES_SINCE, "disk/stop", { id: copy })),
        },
        // With a line that has ended they were let go of already.
        letGo: (sessionId) => {
          const line = this.#lines.get(id);
          line?.atWork.delete(sessionId);
          if (line?.users.delete(sessionId)) line.ask("server/let_go", { sessionId }).catch(() => {});
        },
      };
    });
  }

  /** Has the node of one do something, if that is as new as this request: `since`. */
  async ask<M extends Method>(
    id: string,
    since: number,
    method: M,
    params: Params<M>,
    onSent?: OnSent,
  ): Promise<Results[M]> {
    return await (await this.#lineTo(id, since)).ask(method, params, onSent);
  }

  /** The same, for what comes on a channel of its own just before the answer. */
  async askBytes<M extends Method>(
    id: string,
    since: number,
    method: M,
    params: Omit<Params<M>, "channel">,
  ): Promise<Uint8Array> {
    return await (await this.#lineTo(id, since)).askBytes(method, params);
  }

  /** Once more when the line broke before the answer: that computer knows by `call` whether it has done it. */
  async #askSurely<M extends "chat/begin" | "chat/send">(
    id: string,
    method: M,
    params: Omit<Params<M>, "call">,
  ): Promise<Results[M]> {
    const all = { ...params, call: crypto.randomUUID() } as unknown as Params<M>;
    try {
      return await this.ask(id, COMMANDS_SINCE, method, all);
    } catch (error) {
      if (!(error instanceof LostAnswer)) throw error;
      return await this.ask(id, COMMANDS_SINCE, method, all);
    }
  }

  async #lineTo(id: string, since: number): Promise<Line> {
    const computer = this.#options.computers().find((one) => one.id === id);
    if (!computer) throw new Refused("These two computers do not reach each other");
    if (!computer.online) throw new Error(`${computer.name} ${NOT_CONNECTED}`);
    const line = this.#line(id);
    if ((await line.protocol()) < since)
      throw new Refused(`Veynode on ${computer.name} is too old for this. Update it first`);
    return line;
  }

  stop(): void {
    for (const line of this.#lines.values()) line.end();
  }

  async #askOffers(id: string): Promise<void> {
    const now = Date.now();
    let asked = this.#asked.get(id);
    if (!asked || now - asked.at > SAME_MS) {
      const done = this.#line(id)
        .offers()
        .then(
          (offers) => void this.#offers.set(id, { ...offers, at: Date.now() }),
          // What it said before that is still the best there is.
          () => {},
        );
      asked = { at: now, done };
      this.#asked.set(id, asked);
    }
    const late = Promise.withResolvers<void>();
    // From when it was asked: a second message does not wait as long again.
    const timer = setTimeout(late.resolve, asked.at + OFFERS_MS - now);
    await Promise.race([asked.done, late.promise]).finally(() => clearTimeout(timer));
  }

  #line(id: string): Line {
    const known = this.#lines.get(id);
    if (known) return known;
    const line: Line = new Line(this.#options.open(id), {
      onStopped: this.#options.onStopped,
      onEnd: (isLost) => {
        this.#lines.delete(id);
        if (isLost) this.#lost.add(id);
      },
    });
    this.#lost.delete(id);
    this.#lines.set(id, line);
    return line;
  }
}

/** Fails at once when it is given up, and has that one told. */
async function untilAborted<T>(answer: Promise<T>, signal: AbortSignal | undefined, tell: () => void): Promise<T> {
  const stopped = Promise.withResolvers<never>();
  const stop = () => {
    tell();
    stopped.reject(signal?.reason);
  };
  signal?.addEventListener("abort", stop, { once: true });
  return await Promise.race([answer, stopped.promise]).finally(() => signal?.removeEventListener("abort", stop));
}

const GONE = "That computer went away";

type Heard = { onStopped: (sessionId: string) => void; onEnd: (isLost: boolean) => void };
type Waiting = { resolve: (result: never) => void; reject: (error: Error) => void };

class Line {
  readonly #stream: Stream;
  readonly #on: Heard;
  #isReady = false;
  /** Once it has said hello. */
  readonly #ready = Promise.withResolvers<void>();
  readonly #waiting = new Map<number, Waiting>();
  /** Why agents cannot use its apps, whatever the person there sets. */
  #never: string | undefined;
  global: string | undefined;
  /** Why nothing can be asked of its MCP servers. */
  #noServers: string | undefined;
  /** Whether the person lets agents here run commands there. */
  runsCommands = false;
  /** Those that are installed there, as it said last. */
  agents: Agent[] = [];
  /** What is copied to it, as it said last. */
  readonly copies = new Map<string, DiskCopy>();
  /** It can say which apps it has. */
  #listsApps = false;
  /** These, as it said last. */
  servers: McpServerInfo[] = [];
  /** The sessions here for whose agents one of these may keep something. */
  readonly users = new Set<string>();
  /** Those whose agents have used one since they began to work. */
  readonly atWork = new Set<string>();
  /** 0: they do not understand each other. */
  #protocol = 0;
  /** What came on the channels that are waited for. */
  readonly #came = new Map<number, Uint8Array | undefined>();
  /** Why they cannot now. */
  #why: string | undefined;
  #last = 0;
  #lastChannel = 0;
  /** So many wait for something. */
  #busy = 0;
  #rest: Timer | undefined;
  #ended = false;

  constructor(stream: Stream, on: Heard) {
    this.#stream = stream;
    this.#on = on;
    // Maybe nobody waits for it any more.
    this.#ready.promise.catch(() => {});
    stream.onMessage = (message) => {
      if (typeof message === "string") return this.#hear(JSON.parse(message) as NodeMessage);
      const { channel, payload } = readFrame(message);
      // The line may use that memory again.
      if (this.#came.has(channel)) this.#came.set(channel, payload.slice());
    };
    stream.onClose = () => this.end(true);
  }

  look(): Promise<string | undefined> {
    return this.#afterHello(() => this.#why);
  }

  lookForServers(): Promise<string | undefined> {
    return this.#afterHello(() => this.#noServers);
  }

  /** The names of those that agents here can use. Undefined until it has said so. */
  get openServers(): string[] | undefined {
    if (!this.#isReady) return undefined;
    return this.#noServers === undefined ? this.servers.filter(isOpenToAgents).map(({ name }) => name) : [];
  }

  /** What agents here can use there. Fails when it does not say so. */
  async offers(): Promise<Omit<Offers, "isOld">> {
    return await this.#during(async () => {
      await this.#ready.promise;
      const apps = this.#listsApps && this.#why === undefined ? await this.ask("desktop/apps", {}) : [];
      return { apps, servers: this.openServers ?? [] };
    });
  }

  async #afterHello(why: () => string | undefined): Promise<string | undefined> {
    return await this.#during(async () => {
      const late = Promise.withResolvers<string>();
      const timer = setTimeout(() => late.resolve("does not answer"), LOOK_MS);
      const said = this.#ready.promise.then(why, () => NOT_CONNECTED);
      return await Promise.race([said, late.promise]).finally(() => clearTimeout(timer));
    });
  }

  async protocol(): Promise<number> {
    return await this.#during(async () => {
      await this.#ready.promise;
      return this.#protocol;
    });
  }

  async ask<M extends Method>(method: M, params: Params<M>, onSent?: OnSent): Promise<Results[M]> {
    return await this.#during(async () => {
      await this.#ready.promise;
      // Nobody would answer.
      if (this.#ended) throw new Error(GONE);
      const id = ++this.#last;
      const message = JSON.stringify({ id, method, params });
      const answer = new Promise<Results[M]>((resolve, reject) => {
        this.#waiting.set(id, { resolve, reject });
        this.#stream.send(message);
      });
      const tells = onSent && this.#tellSent(Buffer.byteLength(message), onSent);
      return await answer.finally(() => clearInterval(tells));
    });
  }

  #tellSent(bytes: number, onSent: OnSent): Timer {
    // Packed it is shorter.
    const all = this.#stream.waits() || 1;
    let told = 0;
    const tells = setInterval(() => {
      // What is asked meanwhile waits behind it, and is no step back.
      const waits = Math.min(this.#stream.waits() / all, 1);
      const done = Math.max(told, Math.round(bytes * (1 - waits)));
      if (done > told) onSent(done, bytes);
      told = done;
      if (done === bytes) clearInterval(tells);
    }, TELLS_MS);
    return tells;
  }

  async askBytes<M extends Method>(method: M, params: Omit<Params<M>, "channel">): Promise<Uint8Array> {
    const channel = ++this.#lastChannel;
    this.#came.set(channel, undefined);
    try {
      await this.ask(method, { ...params, channel } as unknown as Params<M>);
      return this.#came.get(channel) ?? new Uint8Array();
    } finally {
      this.#came.delete(channel);
    }
  }

  end(isLost = false): void {
    if (this.#ended) return;
    this.#ended = true;
    clearTimeout(this.#rest);
    this.#stream.close();
    this.#ready.reject(new Error("That computer cannot be reached"));
    for (const { reject } of this.#waiting.values())
      reject(new LostAnswer(`${GONE}. It may have been done all the same`));
    this.#waiting.clear();
    this.#on.onEnd(isLost);
  }

  async #during<T>(work: () => Promise<T>): Promise<T> {
    clearTimeout(this.#rest);
    this.#busy++;
    try {
      return await work();
    } finally {
      this.#busy--;
      if (this.#busy === 0 && this.users.size === 0 && !this.#ended) this.#rest = setTimeout(() => this.end(), REST_MS);
    }
  }

  #hear(message: NodeMessage): void {
    if ("id" in message) {
      const waiting = this.#waiting.get(message.id);
      this.#waiting.delete(message.id);
      if ("error" in message) waiting?.reject(new Refused(message.error));
      else waiting?.resolve(message.result as never);
      return;
    }
    switch (message.event) {
      case "hello": {
        const { hasScreen, config, protocol, servers } = message;
        this.servers = servers;
        this.agents = message.agents;
        this.#listsApps = protocol >= APPS_SINCE;
        if (!speaksWith(message) || protocol < SERVERS_ELSEWHERE_SINCE) this.#noServers = OTHER_VERSION;
        this.global = message.global?.session.id;
        if (speaksWith(message)) this.#protocol = protocol;
        if (!speaksWith(message)) this.#never = OTHER_VERSION;
        else if (!hasScreen) this.#never = "has no apps that agents can use";
        this.#hear({ event: "config", config });
        this.#hear({ event: "copies", copies: message.copies ?? [] });
        this.#isReady = true;
        return this.#ready.resolve();
      }
      case "config":
        this.runsCommands = message.config.remoteCommands;
        this.#why = this.#never ?? (message.config.computerUse ? undefined : "does not let agents use its apps");
        return;
      case "copies":
        for (const copy of message.copies) this.copies.set(copy.id, copy);
        return;
      case "agents":
        this.agents = message.agents;
        return;
      case "servers":
        this.servers = message.servers;
        return;
      case "computer_use_stopped":
        return this.#on.onStopped(message.sessionId);
    }
  }
}
