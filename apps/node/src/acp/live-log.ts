import { metaOf, type SessionEvent, type SessionState } from "@veynode/protocol";

import type { Log } from "./log";
import { outlineOf, parentOf } from "./outline";

/**
 * A page draws what it is told at once, so this is also how often it draws: some fifteen times a second. At thirty a
 * phone has a third more to do, and nobody reads the difference.
 */
const GATHER_MS = 64;
/** For what is folded away, thoughts and what a command prints: each message has a phone's radio up, and it draws. */
const FOLDED_MS = 1000;

type Usage = SessionState["usage"];
type News = {
  events: SessionEvent[];
  usage?: Usage;
  /** Whose thoughts and which commands the pages know of: what these add can wait. */
  known: Set<string>;
  soon?: Timer | undefined;
  /** Runs from the last message on. What waits goes with its end; when nothing does, all of this is forgotten. */
  pause?: Timer | undefined;
};

/**
 * Tells pages what comes to the logs. An agent says a few letters at a time, and what its tools bring back can be a
 * whole file: what comes shortly after each other goes together, as `session/open` would have it.
 */
export class LiveLog {
  readonly #news = new Map<string, News>();

  /** `logOf`: all there is of a session, or undefined once that is gone. */
  constructor(
    private readonly send: (sessionId: string, entries: SessionEvent[], usage: Usage | undefined) => void,
    private readonly logOf: (sessionId: string) => Log | undefined,
  ) {}

  add(sessionId: string, event: SessionEvent): void {
    const news = this.#of(sessionId);
    news.events.push(event);
    // The rest is waited for: a prompt, a question, the end.
    if (event.type !== "update") {
      news.known.clear();
      return this.flush(sessionId);
    }
    const folded = foldedIn(event);
    if (folded === undefined) for (const over of endedBy(event)) news.known.delete(over);
    // The first of it goes soon, for the line that says so. The pause runs, or that first one is about to go.
    else if (news.known.has(folded)) return;
    else news.known.add(folded);
    news.soon ??= setTimeout(() => this.flush(sessionId), GATHER_MS);
  }

  /**
   * How full its context is comes with each step, between what the step wrote and that it is done. It goes with them: by
   * itself it would have what is written there sent whole, only to be left out a moment later.
   */
  use(sessionId: string, usage: Usage): void {
    const news = this.#of(sessionId);
    news.usage = usage;
    news.soon ??= setTimeout(() => this.flush(sessionId), GATHER_MS);
  }

  #of(sessionId: string): News {
    const news = this.#news.get(sessionId) ?? { events: [], known: new Set() };
    this.#news.set(sessionId, news);
    return news;
  }

  /** Sends what there is. To be called before anything else is said of the session, or that comes too early. */
  flush(sessionId: string): void {
    const news = this.#news.get(sessionId);
    if (!news || (news.events.length === 0 && !news.usage)) return;
    const { events, known, usage } = news;
    this.forget(sessionId);
    const log = this.logOf(sessionId);
    if (!log) return;
    if (known.size > 0) {
      const pause = setTimeout(() => {
        const waiting = this.#news.get(sessionId);
        if (waiting?.events.length || waiting?.usage) this.flush(sessionId);
        else this.forget(sessionId);
      }, FOLDED_MS);
      this.#news.set(sessionId, { events: [], known, pause });
    }
    this.send(sessionId, outlineOf(log, events), usage);
  }

  forget(sessionId: string): void {
    const news = this.#news.get(sessionId);
    clearTimeout(news?.soon);
    clearTimeout(news?.pause);
    this.#news.delete(sessionId);
  }
}

type Update = Extract<SessionEvent, { type: "update" }>;

/** The agent's own, or those of the subagent that a call is for. */
export const thoughtOf = (parent: string | undefined) => `thought ${parent ?? ""}`;
export const outputOf = (toolCallId: string) => `output ${toolCallId}`;

/** The thought or the command that this only adds to. */
function foldedIn({ update }: Update): string | undefined {
  if (update.sessionUpdate === "agent_thought_chunk") return thoughtOf(parentOf(update));
  if (update.sessionUpdate !== "tool_call_update") return undefined;
  const { sessionUpdate: _, toolCallId, _meta, ...said } = update;
  const { terminal_output, terminal_output_delta, terminal_exit, veynode } = metaOf(_meta);
  const prints = (terminal_output ?? terminal_output_delta) !== undefined && !terminal_exit && !veynode;
  return prints && Object.values(said).every((one) => one == null) ? outputOf(toolCallId) : undefined;
}

/** What may begin anew after this. A thought goes on beside a call that is there already. */
function endedBy({ update }: Update): string[] {
  if (update.sessionUpdate === "tool_call_update") return [outputOf(update.toolCallId)];
  return [thoughtOf(parentOf(update))];
}
