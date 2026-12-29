import type { BackgroundTask, EndedTask } from "@veynode/protocol";

/** Of those that are over, the last ones are enough. */
const MOST_ENDED = 50;

/** How it ended, in the words of its agent. */
export const endOf = (status: string): EndedTask["how"] =>
  status === "completed" || status === "failed" ? status : "stopped";

/**
 * What an agent does in the background. What is over stays until the person says something again, so that they see how it
 * went.
 */
export class BackgroundTasks {
  running: BackgroundTask[] = [];
  ended: EndedTask[] = [];
  /** When each that runs was first heard of, by id: not every agent says when it began. */
  #heardAt = new Map<string, number>();
  /** How those that are about to go from the list ended, by id: it is said just before. */
  readonly #ends = new Map<string, EndedTask["how"]>();

  /** The list is another one now. */
  set(running: BackgroundTask[], now: number): void {
    const runs = new Set(running.map(({ id }) => id));
    const over = this.running.flatMap((task): EndedTask[] =>
      runs.has(task.id)
        ? []
        : // Of one that nobody says anything of, its agent has ended.
          [{ ...task, canStop: false, endedAt: now, how: this.#ends.get(task.id) ?? "stopped" }],
    );
    // One can be taken up again.
    this.ended = [...this.ended.filter(({ id }) => !runs.has(id)), ...over].slice(-MOST_ENDED);
    this.running = running;
    // Of what the last node has left, some may only be told of in a moment.
    for (const { id } of over) this.#heardAt.delete(id);
    for (const { id } of running) if (!this.#heardAt.has(id)) this.#heardAt.set(id, now);
    this.#ends.clear();
  }

  /** For the next node, when the agent goes on there. */
  get heardAt(): [id: string, at: number][] {
    return [...this.#heardAt];
  }

  set heardAt(left: [id: string, at: number][]) {
    this.#heardAt = new Map(left);
  }

  /** Those that ran already at that time. */
  begunBefore(at: number): BackgroundTask[] {
    return this.running.filter(
      ({ id, startedAt = this.#heardAt.get(id) }) => startedAt !== undefined && startedAt < at,
    );
  }

  ends(id: string, status: string): void {
    if (this.running.some((task) => task.id === id)) this.#ends.set(id, endOf(status));
  }

  /** The person has looked at them. Whether that is new. */
  see(): boolean {
    if (this.ended.every(({ how, seen }) => how !== "failed" || seen)) return false;
    this.ended = this.ended.map((task) => (task.how === "failed" ? { ...task, seen: true } : task));
    return true;
  }

  /** The person says something. Whether some of them went. */
  goOn(): boolean {
    const went = this.ended.length > 0;
    this.ended = [];
    return went;
  }
}
