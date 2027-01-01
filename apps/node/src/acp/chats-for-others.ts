import { type ChatOutcome, type Params, type SessionStatus, writeLetter } from "@veynode/protocol";
import { homedir } from "node:os";
import { resolve } from "node:path";

import { modelNamed, type Outcome, type Work } from "../mcp/office";
import { plainPath } from "../programs";
import type { Correspondent } from "./letters";

const LOOK_MS = 500;
/** So many requests are known again when they are asked once more. */
const MOST_KNOWN = 100;

type Options = {
  /** `by`: the chat there. `letter`: what says so to the agent here. */
  begin: (
    agent: string,
    folder: string | undefined,
    text: string,
    work: Work & { by: string; letter: string },
  ) => string;
  models: (agent: string) => { id: string; name: string }[];
  find: (id: string) => { chat: Correspondent; outcome: () => Outcome | undefined } | undefined;
  /** Whether there is such a session on this computer. */
  isHere: (id: string) => boolean;
  /** Whether the person lets agents on their other computers work here. */
  isOpen: () => boolean;
};

/** Chats here that agents on the person's other computers have begun. Each can reach only its own. */
export class ChatsForOthers {
  readonly #options: Options;
  /** What was done, by the `call` of the request: the chat. */
  readonly #done = new Map<string, string>();

  constructor(options: Options) {
    this.#options = options;
  }

  /** `computer`: the name of the one it is for. Its id. */
  begin(params: Params<"chat/begin">, computer: string): string {
    this.#mustBeOpen();
    const { sessionId, agent, folder, message, title, model, changes, call } = params;
    const before = this.#done.get(call);
    if (before !== undefined) return before;
    const known = model === undefined ? [] : this.#options.models(agent);
    const chosen = model !== undefined && known.length > 0 ? modelNamed(model, known, agent).id : model;
    const place =
      folder === undefined ? undefined : plainPath(resolve(homedir(), folder.replace(/^~(?=$|[\\/])/, ".")));
    const letter = letterOf("began", params, computer, "It began this chat");
    const work = { title, model: chosen, changes, reports: true, by: sessionId, letter };
    const chat = this.#options.begin(agent, place, message, work);
    this.#did(call, chat);
    return chat;
  }

  send(params: Params<"chat/send">, computer: string): SessionStatus {
    this.#mustBeOpen();
    const { sessionId, chat: id, message, call } = params;
    const { chat } = this.#get(sessionId, id);
    if (this.#done.has(call)) return chat.session.status;
    if (chat.goneTo !== undefined) throw new Error(`This chat goes on ${chat.goneTo} now. Nobody reads it here`);
    const { status } = chat.session;
    chat.receive(letterOf("message", params, computer, message), sessionId);
    this.#did(call, id);
    return status;
  }

  async outcome({ sessionId, chat, ms }: Params<"chat/outcome">): Promise<ChatOutcome> {
    for (const until = Date.now() + ms; ; await Bun.sleep(LOOK_MS)) {
      const found = this.#get(sessionId, chat);
      const outcome = found.outcome();
      if (outcome || Date.now() >= until) return { status: found.chat.session.status, ...(outcome && { outcome }) };
    }
  }

  stop({ sessionId, chat: id }: Params<"chat/stop">): void {
    const { chat } = this.#get(sessionId, id);
    chat.release(sessionId);
    if (!chat.isJoined && (chat.session.status !== "idle" || chat.session.background)) chat.stop();
  }

  #mustBeOpen(): void {
    if (!this.#options.isOpen()) throw new Error("The person does not let agents on other computers work on this one");
  }

  #get(by: string, id: string) {
    const found = this.#options.find(id);
    if (!found || found.chat.session.startedBy !== by || this.#options.isHere(by))
      throw new Error("This chat does not exist any more");
    return found;
  }

  #did(call: string, chat: string): void {
    this.#done.set(call, chat);
    const [oldest] = this.#done.keys();
    if (this.#done.size > MOST_KNOWN) this.#done.delete(oldest!);
  }
}

const letterOf = (
  kind: "began" | "message",
  { sessionId, from }: { sessionId: string; from: string },
  computer: string,
  text: string,
): string => writeLetter({ kind, chat: sessionId, from: `${from} · ${computer}`, text });
