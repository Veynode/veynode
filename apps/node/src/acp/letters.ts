import { type Letter, type Session, writeLetter } from "@veynode/protocol";

import type { Outcome } from "../mcp/office";

/** So many go to and fro between two chats before the person is asked whether they should go on. */
const MOST_ALONE = 10;

/** A chat with an agent, as another one can write to it. */
export type Correspondent = {
  session: Session;
  /** The chats it can write to, and that can write to it, unasked. */
  readonly linked: readonly string[];
  link(id: string): void;
  /** Those that wait to hear when it is done. */
  readonly askers: readonly string[];
  /** `asker`: one more of those. */
  receive(text: string, asker: string | undefined): void;
  /** Nobody waits for it any more, or not this one, if it did. */
  release(asker?: string): void;
  /** The person has written in it themselves. */
  readonly isJoined: boolean;
  /** Stops its turn. */
  stop(): void;
  /** Where it goes on now, on another computer, if it does: what is written here would begin it here once more. */
  readonly goneTo?: string | undefined;
};

/** What the chats of this computer write to each other. */
export class Letters {
  /** By pair: how many since the person last wrote in one of the two. */
  readonly #alone = new Map<string, number>();

  constructor(
    private readonly find: (id: string) => Correspondent | undefined,
    private readonly all: () => Correspondent[],
    private readonly nameOf: (agent: string) => string,
  ) {}

  areLinked(one: string, other: string): boolean {
    return this.find(one)?.linked.includes(other) ?? false;
  }

  link(one: string, other: string): void {
    this.#get(one).link(other);
    this.#get(other).link(one);
  }

  /** Whether they have written to each other for long, and nobody looked. */
  areAlone(one: string, other: string): boolean {
    return (this.#alone.get(pairOf(one, other)) ?? 0) >= MOST_ALONE;
  }

  /** The person wrote in this chat, or said that it is to go on. */
  personWrote(id: string): void {
    for (const pair of this.#alone.keys()) if (pair.split(" ").includes(id)) this.#alone.delete(pair);
  }

  /** `reports`: whoever writes hears when the other one is done. Not one that was asked itself: that would never end. */
  send(from: string, to: string, text: string, reports: boolean): void {
    const wants = reports && !this.#get(from).askers.includes(to);
    const { goneTo } = this.#get(to);
    if (goneTo !== undefined) throw new Error(`This chat goes on ${goneTo} now. Nobody reads it here`);
    this.#get(to).receive(this.letter("message", from, text), wants ? from : undefined);
    this.wrote(from, to);
  }

  /** One more without a word of the person's. Also to a chat on another computer. */
  wrote(from: string, to: string): void {
    const pair = pairOf(from, to);
    this.#alone.set(pair, (this.#alone.get(pair) ?? 0) + 1);
  }

  /** Whether `asker` hears by itself what comes of the work of that one. */
  isAwaited(id: string, asker: string): boolean {
    return this.find(id)?.askers.includes(asker) ?? false;
  }

  release(id: string, asker: string): void {
    this.find(id)?.release(asker);
  }

  /** How many work for this one: also what it began and hears nothing of by itself. */
  workingFor(id: string): number {
    return this.all().filter((one) => one.askers.includes(id) || isBegunBy(id, one)).length;
  }

  /** Tells those who wait for it how it stands. `isOver`: they do not wait any more. */
  report(from: Correspondent, kind: Letter["kind"], text: string, isOver: boolean): void {
    const { askers, session } = from;
    // Before they hear it: they may write back at once.
    if (isOver) from.release();
    for (const id of askers)
      try {
        this.find(id)?.receive(this.#write(kind, session, text), undefined);
      } catch (error) {
        console.warn(`The chat ${id} was not told of ${session.id}:`, error);
      }
  }

  /** The person has stopped this one: what it waits for is not to wake it. */
  forget(id: string): void {
    for (const one of this.all()) one.release(id);
  }

  /** The same, and those that it began and that are at work stop too, but for those that the person has written in. */
  stop(id: string): void {
    const its = this.#stoppable(id);
    // Before: what they say of their end is not to wake it either.
    this.forget(id);
    for (const one of its) one.stop();
  }

  /** Only `those` of them: what waited for them is over, and nobody else hears of them. */
  stopThose(id: string, those: ReadonlySet<string>): void {
    for (const one of this.#stoppable(id)) if (those.has(one.session.id)) one.stop();
  }

  #stoppable(id: string): Correspondent[] {
    return this.all().filter((one) => isBegunBy(id, one) && !one.isJoined);
  }

  letter(kind: Letter["kind"], from: string, text: string): string {
    return this.#write(kind, this.#get(from).session, text);
  }

  #write(kind: Letter["kind"], { id, agent = "", title }: Session, text: string): string {
    return writeLetter({ kind, chat: id, from: [this.nameOf(agent), title].filter(Boolean).join(" · "), text });
  }

  #get(id: string): Correspondent {
    const chat = this.find(id);
    if (!chat) throw new Error("This chat does not exist any more");
    return chat;
  }
}

/** What those who asked for its work hear of how it came out. */
export function wordsOn({ how, text }: Outcome): string {
  if (how !== "stopped") return text ?? "It ended without a word. read_chat has how far it came";
  return `The person has stopped it.${text === undefined ? "" : ` Before that it said:\n${text}`}`;
}

const isBegunBy = (id: string, { session }: Correspondent): boolean =>
  session.startedBy === id && (session.status !== "idle" || session.background === true);

const pairOf = (one: string, other: string): string => [one, other].toSorted().join(" ");
