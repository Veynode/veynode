/** How much of a new measure counts: one that was slow by chance changes little. */
const NEW = 0.3;
/** Another way has to be faster by so much, and while one is in use for so many rounds in a row. */
const BETTER = 1.5;
const ROUNDS = 3;
/** One that was worse than the relay may be better by then. */
const POOR_MS = 600_000;

/** A way that works, by its address. `ms`: how long a word there and back takes. */
export type Path = { address: string; ms: number };

/**
 * Which of several ways to a device is the fastest. One that is as fast on average but less even comes after the other,
 * and one that lost much is left out for some time, or until all others did too. For little no line is changed, so it does not go to and fro.
 */
export class Ranking {
  readonly #all = new Map<string, { ms: number; swing: number; last: number }>();
  /** Until when each is left out. */
  readonly #poor = new Map<string, number>();
  #wins = 0;

  /** `least`: so many milliseconds are worth another line. */
  constructor(private readonly least: number) {}

  /** A round. `isAll`: the ways that are not in it do not work any more, and are not only unknown. */
  measured(paths: Path[], isAll = true): void {
    const now = new Map<string, number>();
    for (const { address, ms } of paths) now.set(address, Math.min(ms, now.get(address) ?? Infinity));
    if (isAll) for (const address of this.#all.keys()) if (!now.has(address)) this.#all.delete(address);
    for (const [address, ms] of now) {
      if (ms === Infinity) {
        this.#all.delete(address);
        continue;
      }
      const old = this.#all.get(address) ?? { ms, swing: 0 };
      const swing = old.swing + NEW * (Math.abs(ms - old.ms) - old.swing);
      this.#all.set(address, { ms: old.ms + NEW * (ms - old.ms), swing, last: ms });
    }
  }

  /** All that work, the best one first. */
  get order(): string[] {
    const usable = [...this.#all.keys()].filter((address) => !this.#isPoor(address));
    return usable.sort((a, b) => this.#score(a) - this.#score(b));
  }

  /** The best one, if it is much better than this one. Undefined: than none. */
  better(than: string | undefined): string | undefined {
    const [best] = this.order;
    if (best === undefined || best === than) return undefined;
    const [its, other] = [this.#score(best), this.#score(than)];
    return this.#isWorth(its, other) ? best : undefined;
  }

  /** The same once a round while a line is in use: only when that has been so for some time. */
  challenger(to: string): string | undefined {
    const best = this.better(to);
    const last = (address: string) => this.#all.get(address)?.last ?? Infinity;
    // One slow answer is still in the average for some rounds, so the last ones have to say the same.
    const isWin = best !== undefined && this.#isWorth(last(best), last(to));
    this.#wins = isWin ? this.#wins + 1 : 0;
    if (this.#wins < ROUNDS) return undefined;
    this.#wins = 0;
    return best;
  }

  /** A line over it was worse than the relay, or did not open. */
  poor(address: string, ms = POOR_MS): void {
    this.#poor.set(address, performance.now() + ms);
    if (this.order.length === 0) this.#poor.clear();
  }

  #isPoor(address: string): boolean {
    return performance.now() < (this.#poor.get(address) ?? 0);
  }

  #isWorth(its: number, other: number): boolean {
    return its * BETTER < other && other - its > this.least;
  }

  /** The networks are others, so what was poor need not be. */
  forgive(): void {
    this.#poor.clear();
  }

  #score(address: string | undefined): number {
    const one = address === undefined || this.#isPoor(address) ? undefined : this.#all.get(address);
    return one ? one.ms + one.swing : Infinity;
  }
}
