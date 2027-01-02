import type { NodeMessage, Session } from "@veynode/protocol";

type Hello = Extract<NodeMessage, { event: "hello" }>;
/** `hash`: as the session was at the last look. Undefined: it was not in the list. `at`: when it changed last. */
type Known = { hash: unknown; at: number };

/**
 * What a page that comes back has missed of the list of sessions. A page says with its next connection what `toldAs` it
 * had with its last `hello`, and has heard some of the events since then, nobody knows how many.
 */
export class ToldSessions {
  /** Another run of the node counts anew. */
  readonly #run = crypto.randomUUID().slice(0, 8);
  readonly #known = new Map<string, Known>();
  #at = 0;

  /** The pages were told of it. One may have missed that it is as before again, so this counts as a change too. */
  touch(sessionId: string): void {
    this.#known.set(sessionId, { hash: this.#known.get(sessionId)?.hash, at: ++this.#at });
  }

  /** All of them, unless the page has those of a `hello` of this run: then what has changed since, and what has gone. */
  since(toldAs: string | undefined, sessions: Session[]): Pick<Hello, "sessions" | "toldAs" | "gone"> {
    this.#look(sessions);
    const now = { toldAs: `${this.#run}.${this.#at}` };
    const [run, count = ""] = toldAs?.split(".") ?? [];
    const last = /^\d+$/.test(count) ? Number(count) : Infinity;
    if (run !== this.#run || last > this.#at) return { ...now, sessions };
    return {
      ...now,
      sessions: sessions.filter(({ id }) => this.#known.get(id)!.at > last),
      gone: [...this.#known].flatMap(([id, { hash, at }]) => (hash === undefined && at > last ? [id] : [])),
    };
  }

  /** Compares them all, so that nothing depends on every change having been told. */
  #look(sessions: Session[]): void {
    const there = new Set<string>();
    for (const session of sessions) {
      there.add(session.id);
      const hash = Bun.hash(JSON.stringify(session));
      if (this.#known.get(session.id)?.hash !== hash) this.#known.set(session.id, { hash, at: ++this.#at });
    }
    for (const [id, { hash }] of this.#known)
      if (hash !== undefined && !there.has(id)) this.#known.set(id, { hash: undefined, at: ++this.#at });
  }
}
