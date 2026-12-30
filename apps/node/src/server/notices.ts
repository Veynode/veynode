import { isFullChat, type Notice, type Session } from "@veynode/protocol";

/** A turn may end and the next one begin at once, or a question be answered by a rule. */
const SETTLE_MS = 2000;
/** So long after a page last said that the person uses it, they have walked away. Pages say it more often than that. */
const ATTENDS_MS = 60_000;
/** A chat that is shown for less is not looked at: a finger that scrolls the list opens those under it, too. */
const GLANCE_MS = 1000;
/** Who was at a page for this long after an agent was done has seen it in the list there. */
const OLD_MS = 10 * 60_000;

/** A page that is connected. */
export type Attending = {
  /** The sessions that it shows, and since when. */
  open: ReadonlyMap<string, number>;
  /** When it last said that the person uses it. Undefined: they do not. */
  attendedAt?: number | undefined;
};

type Told = { isBusy: boolean; asked?: string | undefined };
/** `asked`: the question that waits. Without one the agent is done. */
type Waiting = { at: number; asked?: string | undefined; notice?: Notice };

type Options = {
  pages: () => Iterable<Attending>;
  find: (sessionId: string) => Session | undefined;
  /**
   * Whether its last turn is nothing to tell: the person themselves stopped it, its agent found nothing to say, or only
   * another agent waits for it.
   */
  isNothing: (session: Session) => boolean;
  /** `isSo`: whether it is still to be told, for one that cannot be sent at once. */
  tell: (notice: Notice, isDone: boolean, isSo: () => boolean) => void;
  /** The person has yet to look at what came of it, or has now. */
  mark: (sessionId: string, unseen: boolean) => void;
};

const askedBy = ({ asking, takeover }: Session) => asking?.requestId ?? takeover?.requestId;
/** The chat in whose page a session is. */
const pageOf = (session: Session) => (isFullChat(session) ? session.id : session.parentSessionId!);
/** Until when somebody is at that page, as far as it has said. */
const thereUntil = ({ attendedAt = -Infinity }: Attending) => attendedAt + ATTENDS_MS;

/**
 * Finds out what the person has to be told of: a question that waits for them, or an agent that is done. While they use
 * Veynode, on whatever device, it waits: they see it there. Once they have left, they hear what is still so. A chat
 * whose agent was done while they did not look at it is marked in the list, until they open it.
 */
export class Notices {
  readonly #told = new Map<string, Told>();
  readonly #waiting = new Map<string, Waiting>();
  /** When those were done of which it is not said yet whether the person looks at them. */
  readonly #ended = new Map<string, number>();
  /** What was told and since then has not been answered, seen or overtaken. */
  readonly #sent = new Map<string, Waiting>();
  #next: Timer | undefined;

  constructor(private readonly options: Options) {}

  /** A session is new, or its line in the list is another one. */
  hear(session: Session): void {
    // Whoever types in a terminal is there.
    if (session.agent === undefined) return;
    const { id, status, archivedAt } = session;
    const before = this.#told.get(id);
    const now = toldOf(session);
    this.#told.set(id, now);
    const waits = this.#waiting.get(id);
    if (now.asked !== undefined) {
      if (now.asked !== before?.asked) this.#waiting.set(id, { at: Date.now(), asked: now.asked });
    } else if (waits?.asked !== undefined || status !== "idle") this.#waiting.delete(id);
    const sent = this.#sent.get(id);
    const isOver = sent?.asked === undefined ? now.asked !== undefined || status !== "idle" : now.asked !== sent.asked;
    if (isOver || archivedAt !== undefined) this.#sent.delete(id);
    if (status !== "idle" || archivedAt !== undefined) this.#ended.delete(id);
    // A side chat is beside what the person does, and nobody waits for it elsewhere.
    if (before?.isBusy && status === "idle" && isFullChat(session) && !this.options.isNothing(session)) {
      this.#waiting.set(id, { at: Date.now() });
      // A run is in no list.
      if (!session.run) this.#ended.set(id, Date.now());
    }
    this.look();
  }

  /** Its agent was done, and now it goes on elsewhere: that is what is said of it then. */
  gone(sessionId: string, notice: Notice): void {
    const waits = this.#waiting.get(sessionId);
    if (!waits || waits.asked !== undefined) return;
    this.#waiting.set(sessionId, { at: Date.now(), notice });
  }

  /** Something else came to its end there that the person waits for. */
  came(sessionId: string, notice: Notice): void {
    this.#waiting.set(sessionId, { at: Date.now(), notice });
    this.#ended.set(sessionId, Date.now());
    this.look();
  }

  forget(sessionId: string): void {
    this.#told.delete(sessionId);
    this.#waiting.delete(sessionId);
    this.#ended.delete(sessionId);
    this.#sent.delete(sessionId);
  }

  /** The person was at this page until now, and goes away from it, or only from that session. To be called before. */
  leave(page: Attending, sessionId?: string): void {
    const now = Date.now();
    if (thereUntil(page) <= now) return;
    for (const [id, since] of page.open)
      if ((sessionId ?? id) === id && since + GLANCE_MS <= now) {
        this.#ended.delete(id);
        this.#sent.delete(id);
      }
  }

  /** Tells what is due. To be called whenever a page says something about the person, too. */
  look(): void {
    clearTimeout(this.#next);
    const now = Date.now();
    const pages = [...this.options.pages()];
    const left = Math.max(...pages.map(thereUntil), -Infinity);
    const isSeen =
      (session: Session, at: number) =>
      ({ open, attendedAt = -Infinity }: Attending) =>
        attendedAt > at && open.has(pageOf(session));
    let next = Infinity;
    for (const [id, { at }] of this.#sent) {
      const session = this.options.find(id);
      if (!session || pages.some(isSeen(session, at))) this.#sent.delete(id);
    }
    for (const [id, { at, asked, notice }] of this.#waiting) {
      const session = this.options.find(id);
      // A question that they saw and left is still one.
      if (!session || (asked === undefined && pages.some(isSeen(session, at)))) {
        this.#waiting.delete(id);
        continue;
      }
      // It is about to go on elsewhere, and there is only something to say once it has.
      if (asked === undefined && session.move && session.move.why === undefined) continue;
      const due = Math.max(at + SETTLE_MS, left);
      if (due > now) {
        next = Math.min(next, due);
        continue;
      }
      this.#waiting.delete(id);
      if (asked === undefined && now - at >= OLD_MS) continue;
      const sent = { at: now, asked };
      this.#sent.set(id, sent);
      this.options.tell(notice ?? noticeOf(session), asked === undefined, () => this.#sent.get(id) === sent);
    }
    const marks: [sessionId: string, unseen: boolean][] = [];
    for (const [id, at] of this.#ended) {
      const session = this.options.find(id);
      // The first moment at which it is more than a glance.
      const seen = session
        ? Math.min(...pages.filter(isSeen(session, at)).map(({ open }) => open.get(id)! + GLANCE_MS))
        : 0;
      if (seen > now) {
        // Who has it before them may only read.
        const there = Math.max(...pages.filter(({ open }) => open.has(id)).map(thereUntil), -Infinity);
        const until = seen < Infinity ? seen : there;
        if (until > now) {
          next = Math.min(next, until);
          continue;
        }
        marks.push([id, true]);
      }
      this.#ended.delete(id);
    }
    for (const page of pages) {
      if (thereUntil(page) <= now) continue;
      for (const [id, since] of page.open) {
        if (!this.options.find(id)?.unseen) continue;
        if (since + GLANCE_MS > now) next = Math.min(next, since + GLANCE_MS);
        else marks.push([id, false]);
      }
    }
    if (next < Infinity) this.#next = setTimeout(() => this.look(), next - now).unref();
    // Last: each has this look once more.
    for (const [id, unseen] of marks) this.options.mark(id, unseen);
  }

  stop(): void {
    clearTimeout(this.#next);
    this.#waiting.clear();
    this.#ended.clear();
    this.#sent.clear();
  }
}

const toldOf = (session: Session): Told => ({ isBusy: session.status !== "idle", asked: askedBy(session) });

const MOST_BODY = 300;

/** As much as a phone shows of it. A letter takes up to four bytes, and more than some 4000 no push service takes. */
const cut = (text: string, most: number) => {
  const letters = [...text];
  return letters.length > most ? `${letters.slice(0, most - 1).join("")}…` : text;
};

/** For a device that hears several computers: which one this comes from. */
export const fromComputer = (notice: Notice, computer: string): Notice => ({
  ...notice,
  body: cut(`${computer} · ${notice.body}`, MOST_BODY),
});

function noticeOf(session: Session): Notice {
  const { title, said, asking, takeover, run, move } = session;
  const asked = asking?.text ?? takeover?.task;
  const stays = move?.why && `${move.failed ? "Could not move" : "Waits to move"} to ${move.computer}: ${move.why}`;
  return {
    sessionId: pageOf(session),
    title: cut(title || "New chat", 100),
    body: cut(asked === undefined ? stays || said || "Done" : `Waits for you: ${asked}`, MOST_BODY),
    ...(run && { task: run.task }),
    // Not when something else is asked first, which stands in the chat.
    ...(takeover && (asking?.requestId ?? takeover.requestId) === takeover.requestId && { take: takeover.requestId }),
  };
}
