import type { CommandKey, CommandSaid } from "@veynode/protocol";
import { statSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";

import { ownEnvironment, shellRunning, withSearchPath } from "../programs";
import { plainText } from "./plain-text";
import type { Terminals } from "./terminals";

/** So long a call waits for a command. Agents give up a call after a minute, and are told before that how it stands. */
const WAIT_MS = 45_000;
const LOOK_MS = 100;
/** What has printed a question and nothing after it for so long waits for an answer. */
const QUIET_MS = 3000;
/** Where a line stays open behind one of these, somebody is to write something there. */
const QUESTION = /[?:>\])]$/;
/** So many run beside each other at most, each in a tab. */
const MOST = 5;
/** An agent gets no more at once: it would have it before it for the rest of the chat. */
const MOST_TEXT = 20_000;

const KEYS: Record<CommandKey, string> = {
  ...{ ctrl_c: "\x03", ctrl_d: "\x04", enter: "\r", escape: "\x1b", tab: "\t", space: " " },
  ...{ up: "\x1b[A", down: "\x1b[B" },
};

export type Started = Pick<CommandSaid, "terminal" | "title">;
/** What an agent does in its terminal. Without both it only waits. `text`: typed, with Return after it. */
export type Typing = { text?: string | undefined; key?: CommandKey | undefined };
/** `signal`: nobody waits for it any more, and then it is interrupted. `ms`: how long it is waited for. */
export type Waiting = { signal?: AbortSignal | undefined; ms?: number | undefined };

/** The commands of the agent of one chat, each in a terminal of the agent's own beside it, where the person can watch. */
export class OwnCommands {
  readonly #terminals: Pick<Terminals, "own" | "addOwn" | "get">;
  readonly #folder: string;
  readonly #name: string | undefined;
  readonly #chat: string | undefined;
  /** Up to where the agent has heard what is printed in each. */
  readonly #told = new Map<string, number>();
  /** One after the other, so that no two take the same terminal. */
  #starting: Promise<unknown> = Promise.resolve();

  /** `chat`: of this one on another computer, and `name` is then what its terminals are called. */
  constructor(
    terminals: Pick<Terminals, "own" | "addOwn" | "get">,
    folder: string,
    { name, chat }: { name?: string; chat?: string } = {},
  ) {
    this.#terminals = terminals;
    this.#folder = folder;
    this.#name = name;
    this.#chat = chat;
  }

  /** Starts one, and says in which terminal. `use` waits for it. */
  async start(command: string, folder = "", signal?: AbortSignal): Promise<Started> {
    const cwd = resolve(this.#folder, folder.replace(/^~(?=$|[\\/])/, homedir()));
    if (!statSync(cwd, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`There is no folder ${cwd}`);
    const starting = this.#starting.then(async () => {
      signal?.throwIfAborted();
      const id = await this.#free();
      // No pager: it would wait for keys.
      const env = { ...withSearchPath(ownEnvironment()), PAGER: "cat", GIT_PAGER: "cat" };
      await this.#terminals.get(id).run({ command: shellRunning(command), shown: command, cwd, env });
      this.#told.delete(id);
      return { terminal: id, title: this.#titleOf(id) };
    });
    this.#starting = starting.catch(() => {});
    return starting;
  }

  /** Waits until one is over or wants something, but not for ever. What is typed goes into it first. */
  async use(id: string, { text, key }: Typing, waiting: Waiting = {}): Promise<CommandSaid> {
    if (!this.#own.some((one) => one.id === id)) throw new Error(`${id} is no terminal of yours${this.#names()}`);
    const typed = `${text === undefined ? "" : `${text}\r`}${key === undefined ? "" : KEYS[key]}`;
    if (typed !== "") {
      const how = await this.#terminals.get(id).typeIn(typed);
      if (how === "over") throw new Error("Nothing runs in this terminal any more, so nothing was typed");
      if (how === "secret")
        throw new Error("Only the person can type there, as it asks for a secret or was given one. Nothing was typed");
    }
    return this.#wait(id, waiting, typed !== "");
  }

  get #own() {
    return this.#terminals.own(this.#chat);
  }

  #titleOf(id: string): string {
    return this.#own.find((one) => one.id === id)?.title ?? "";
  }

  #names(): string {
    const all = this.#own.map(({ id, title }) => `${id} (${title})`);
    return all.length > 0 ? `. Yours are: ${all.join(", ")}` : ": you have none now";
  }

  /** One in which nothing runs, so that they do not pile up. */
  async #free(): Promise<string> {
    const own = this.#own;
    for (const { id } of own) if ((await this.#terminals.get(id).ran())?.isOver ?? true) return id;
    if (own.length >= MOST)
      throw new Error(`${MOST} commands of yours run already. Wait for one or end it with ctrl_c${this.#names()}`);
    return this.#terminals.addOwn(this.#name, this.#chat);
  }

  async #wait(id: string, { signal, ms = WAIT_MS }: Waiting, isAnswered = false): Promise<CommandSaid> {
    const terminal = this.#terminals.get(id);
    const title = this.#titleOf(id);
    const from = this.#told.get(id) ?? 0;
    const since = Date.now();
    let [end, quietSince, askedAt] = [-1, since, undefined as number | undefined];
    let hasLooked = false;
    for (;;) {
      if (signal?.aborted) {
        await terminal.typeIn(KEYS.ctrl_c).catch(() => {});
        throw signal.reason;
      }
      const now = await terminal.ran();
      const isOver = !now || now.isOver;
      // For a moment it may still stand as it did before what was typed.
      const isSecret = now?.askedAt !== undefined && now.askedAt === askedAt;
      askedAt = now?.askedAt;
      if (now && now.end !== end) [end, quietSince, hasLooked] = [now.end, Date.now(), false];
      let asks = false;
      if (!isOver && !isSecret && !hasLooked && Date.now() - quietSince >= QUIET_MS) {
        hasLooked = true;
        const output = (await terminal.ran(from))?.output ?? "";
        // What it printed before the answer is no new question.
        asks = QUESTION.test(lastLine(output)) && (!isAnswered || end > from);
      }
      if (isOver || isSecret || asks || Date.now() - since >= ms) {
        const said = await terminal.ran(from);
        if (!said) return { terminal: id, title, state: "gone", output: "" };
        this.#told.set(id, said.end);
        const { lines, fullScreen } = plainText(said.output ?? "");
        const all = lines.join("\n");
        const state = said.isOver ? "over" : isSecret ? "secret" : asks ? "asks" : "runs";
        return {
          ...{ terminal: id, title, state },
          ...(said.isOver && said.code !== undefined && { code: said.code }),
          output: all.slice(-MOST_TEXT),
          ...(said.isCut || all.length > MOST_TEXT ? { isCut: true as const } : {}),
          ...(fullScreen && !said.isOver && { fullScreen: true as const }),
        };
      }
      await Bun.sleep(LOOK_MS);
    }
  }
}

/** Empty when it ended with a line break: then nothing is asked there. */
function lastLine(output: string): string {
  if (/[\r\n]\s*$/.test(output)) return "";
  return plainText(output).lines.at(-1)?.trimEnd() ?? "";
}
