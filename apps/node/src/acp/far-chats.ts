import { type ChatOutcome, type Letter, type SessionStatus, writeLetter } from "@veynode/protocol";

import type { Far, FarWork } from "../mcp/office";
import type { OtherComputer } from "../mcp/other-computer";
import type { FarChat } from "../store/session-store";
import { wordsOn } from "./letters";

/** So long that computer is asked to wait for the end of the work, before it is asked anew. */
const WAITS_MS = 4 * 60_000;
/** No answer came by then: the line may be dead, and nobody noticed. */
const LATE_MS = 30_000;
/** So long after one that did not answer it is asked again, and at most so long. */
const AGAIN_MS = 2_000;
const MOST_AGAIN_MS = 60_000;
/** A computer that has been out of the account for so long is not coming back. */
const GONE_MS = 60 * 60_000;

type FarOnes = Far["chats"];
type Options = {
  /** The chat here whose agent begins them. */
  own: string;
  others: () => OtherComputer[];
  /** That chat in words: its agent and its title. */
  from: () => string;
  kept: () => FarChat[];
  keep: (chats: FarChat[]) => void;
  /** Its agent is to read this. */
  receive: (letter: string) => void;
};

/**
 * The chats on other computers that the agent of one chat here has given work to. Their computers cannot call this one,
 * so it waits there for their end, also after a restart, and when one of the two was away.
 */
export class FarChats implements FarOnes {
  readonly #options: Options;
  /** Those that are waited for. */
  readonly #waiting = new Map<string, AbortController>();

  constructor(options: Options) {
    this.#options = options;
  }

  /** How many this chat waits to hear of. */
  get working(): number {
    return this.#options.kept().filter(({ waits }) => waits).length;
  }

  /** `there`: its computer. It fails when that is in the account no more. */
  find(id: string): (FarChat & { there: () => OtherComputer }) | undefined {
    const one = this.#options.kept().find(({ chat }) => chat === id);
    return one && { ...one, there: () => this.#computerOf(one) };
  }

  hears(id: string): boolean {
    return this.find(id)?.waits === true;
  }

  async begin(there: OtherComputer, { agent, reports, ...work }: FarWork): Promise<string> {
    const { own, from, kept, keep } = this.#options;
    const chat = await there.chats.begin({ ...work, sessionId: own, from: from(), agent: agent.id });
    keep([...kept(), { chat, device: there.id, agent: agent.name, title: work.title }]);
    if (reports) this.#await(chat);
    return chat;
  }

  async send(id: string, message: string, reports: boolean): Promise<SessionStatus> {
    const { own, from } = this.#options;
    const { chats } = this.#get(id).there();
    // What it has said before is not the answer to this.
    const waited = this.hears(id);
    this.release(id);
    try {
      const status = await chats.send({ sessionId: own, from: from(), chat: id, message });
      if (reports) this.#await(id);
      return status;
    } catch (error) {
      if (waited) this.#await(id);
      throw error;
    }
  }

  /** How its work came out, or how it is after `ms`. */
  async outcome(id: string, ms: number, signal?: AbortSignal): Promise<ChatOutcome | { gone: string }> {
    const late = Promise.withResolvers<never>();
    const timer = setTimeout(() => late.reject(new Error("That computer does not answer")), ms + LATE_MS);
    const giveUp = () => late.reject(signal?.reason);
    signal?.addEventListener("abort", giveUp, { once: true });
    try {
      signal?.throwIfAborted();
      const said = this.#get(id).there().chats.outcome({ sessionId: this.#options.own, chat: id, ms });
      return await Promise.race([said, late.promise]);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", giveUp);
    }
  }

  /** What comes of its work does not come here by itself any more. */
  release(id: string): void {
    this.#waiting.get(id)?.abort();
    this.#waiting.delete(id);
    this.#set(id, undefined);
  }

  /** None of them is to wake this chat. */
  forget(): void {
    for (const { chat, waits } of this.#options.kept()) if (waits) this.release(chat);
  }

  /** The person has stopped this chat, and with it what works for it. `those`: only these, which a script waited for. */
  stop(those?: ReadonlySet<string>): void {
    for (const { chat, waits, device } of this.#options.kept()) {
      if (those ? !those.has(chat) : !waits) continue;
      this.release(chat);
      const there = this.#options.others().find(({ id }) => id === device);
      there?.chats.stop({ sessionId: this.#options.own, chat });
    }
  }

  /** After a restart. */
  resume(): void {
    for (const { chat, waits } of this.#options.kept()) if (waits && !this.#waiting.has(chat)) this.#await(chat);
  }

  /** The node stops, or the chat is gone. What is waited for stays kept. */
  end(): void {
    for (const stop of this.#waiting.values()) stop.abort();
    this.#waiting.clear();
  }

  #await(id: string): void {
    this.#waiting.get(id)?.abort();
    const stop = new AbortController();
    this.#waiting.set(id, stop);
    this.#set(id, true);
    void this.#hear(id, stop.signal);
  }

  async #hear(id: string, signal: AbortSignal): Promise<void> {
    let pause = AGAIN_MS;
    let lastThere = Date.now();
    let toldWaiting = false;
    while (!signal.aborted) {
      const { device } = this.#get(id);
      if (this.#options.others().some((one) => one.id === device)) lastThere = Date.now();
      else if (Date.now() - lastThere > GONE_MS)
        return this.#tell(id, "failed", "Its computer is not in the account any more", true);
      try {
        const said = await this.outcome(id, WAITS_MS, signal);
        if (signal.aborted) return;
        pause = AGAIN_MS;
        if ("gone" in said) return this.#tell(id, "stopped", said.gone, true);
        if (said.outcome) return this.#tell(id, said.outcome.how, wordsOn(said.outcome), true);
        if (said.status === "waiting" && !toldWaiting) {
          toldWaiting = true;
          this.#tell(id, "waiting", "It waits for the person, who sees it there", false);
        }
      } catch {
        if (signal.aborted) return;
        await rest(pause, signal);
        pause = Math.min(pause * 2, MOST_AGAIN_MS);
      }
    }
  }

  #tell(id: string, kind: Letter["kind"], text: string, isOver: boolean): void {
    const one = this.#get(id);
    const name = this.#options.others().find((there) => there.id === one.device)?.name;
    // Before its agent hears it: that may write back at once.
    if (isOver) this.release(id);
    const from = [one.agent, one.title, name].filter(Boolean).join(" · ");
    try {
      this.#options.receive(writeLetter({ kind, chat: id, from, text }));
    } catch (error) {
      console.warn(`The chat ${this.#options.own} was not told of ${id}:`, error);
    }
  }

  #set(id: string, waits: true | undefined): void {
    const { kept, keep } = this.#options;
    const one = kept().find(({ chat }) => chat === id);
    if (one && one.waits !== waits) keep(kept().map((other) => (other === one ? { ...one, waits } : other)));
  }

  #get(id: string) {
    const one = this.find(id);
    if (!one) throw new Error("There is no such chat");
    return one;
  }

  #computerOf({ device }: FarChat): OtherComputer {
    const there = this.#options.others().find(({ id }) => id === device);
    if (!there) throw new Error("Its computer is not in the account any more");
    return there;
  }
}

/** Nothing is kept running for it. */
function rest(ms: number, signal: AbortSignal): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  const timer = setTimeout(resolve, ms).unref();
  signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
  return promise;
}
