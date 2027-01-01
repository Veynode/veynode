import type { CommandSaid, Params } from "@veynode/protocol";
import { homedir } from "node:os";

import type { Bench } from "../bench";
import { OwnCommands, type Started } from "./own-commands";
import type { Terminals } from "./terminals";

/** A terminal in which nothing runs, of a chat that has not used it for so long, makes room when another one begins. */
const UNUSED_MS = 60 * 60_000;
/** How often they are looked at while something runs in one. */
const LOOK_MS = 10_000;

type Options = {
  bench: Bench;
  terminals: Terminals;
  /** Whether the person lets agents on their other computers run commands here. */
  isOpen: () => boolean;
  /** Whether something runs here for one of them now. */
  onWork: (atWork: boolean) => void;
};

/**
 * Commands here of agents on the person's other computers, each in a tab of Global, where the person can watch and end
 * it. They outlive the connection, like those that the person starts from afar. `Line`: that connection.
 */
export class CommandsForOthers<Line> {
  readonly #options: Options;
  readonly #chats = new Map<string, { commands: OwnCommands; usedAt: number }>();
  /** What is waited for, by the ids that each connection gave it. */
  readonly #calls = new Map<Line, Map<string, AbortController>>();
  /** So many were begun. */
  #begun = 0;
  #isWatching = false;

  constructor(options: Options) {
    this.#options = options;
  }

  get isAtWork(): boolean {
    return [...this.#calls.values()].some(({ size }) => size > 0);
  }

  /** `from`: the name of that computer. */
  async start({ sessionId, command, folder }: Params<"command/start">, from: string): Promise<Started> {
    this.#mustBeOpen();
    await this.#makeRoom(sessionId);
    this.#mustBeOpen();
    const started = await this.#of(sessionId, from).start(command, folder);
    this.#begun++;
    void this.#watch();
    return started;
  }

  async use(line: Line, params: Params<"command/use">, from: string): Promise<CommandSaid> {
    this.#mustBeOpen();
    const { sessionId, terminal, text, key, ms, call } = params;
    const stop = new AbortController();
    const calls = this.#calls.get(line) ?? new Map<string, AbortController>();
    this.#calls.set(line, calls.set(call, stop));
    try {
      return await this.#of(sessionId, from).use(terminal, { text, key }, { signal: stop.signal, ms });
    } finally {
      calls.delete(call);
    }
  }

  cancel(line: Line, call: string): void {
    this.#calls.get(line)?.get(call)?.abort(new Error("The person has stopped this"));
  }

  end(sessionId: string, terminal: string): void {
    if (this.#options.terminals.own(sessionId).some(({ id }) => id === terminal)) this.#options.bench.close([terminal]);
  }

  /** The person does not want it any more: all that runs ends. */
  endAll(): void {
    this.#options.bench.close(this.#tabs.map(({ id }) => id));
  }

  /** A connection is gone. What it waited for goes on. */
  left(line: Line): void {
    this.#calls.delete(line);
  }

  #mustBeOpen(): void {
    if (!this.#options.isOpen())
      throw new Error("The person does not let agents on other computers run commands on this one");
  }

  #of(sessionId: string, from: string): OwnCommands {
    const known = this.#chats.get(sessionId);
    const commands =
      known?.commands ??
      new OwnCommands(this.#options.terminals, homedir(), { name: `Agent on ${from}`, chat: sessionId });
    this.#chats.set(sessionId, { commands, usedAt: Date.now() });
    return commands;
  }

  get #tabs(): { id: string; chat: string }[] {
    return this.#options.bench.state.tabs.flatMap((tab) =>
      tab.kind === "terminal" && tab.runs && tab.chat !== undefined ? [{ id: tab.id, chat: tab.chat }] : [],
    );
  }

  async #makeRoom(sessionId: string): Promise<void> {
    const isUnused = (chat: string) => Date.now() - (this.#chats.get(chat)?.usedAt ?? 0) > UNUSED_MS;
    for (const { id, chat } of this.#tabs) {
      if (chat !== sessionId && isUnused(chat)) await this.#options.terminals.dropIdle(id);
    }
    const left = new Set(this.#tabs.map(({ chat }) => chat));
    for (const chat of this.#chats.keys()) if (!left.has(chat) && isUnused(chat)) this.#chats.delete(chat);
  }

  /** Tells that something runs, until nothing does. */
  async #watch(): Promise<void> {
    if (this.#isWatching) return;
    this.#isWatching = true;
    this.#options.onWork(true);
    for (let seen = -1; seen !== this.#begun || (await this.#runsSomething());) {
      seen = this.#begun;
      await Bun.sleep(LOOK_MS);
    }
    this.#isWatching = false;
    this.#options.onWork(false);
  }

  async #runsSomething(): Promise<boolean> {
    for (const { id } of this.#tabs) {
      const ran = await this.#options.terminals
        .get(id)
        .ran()
        .catch(() => undefined);
      if (ran && !ran.isOver) return true;
    }
    return false;
  }
}
