import { fontsVersion } from "./fonts";

export type Key = string | number;

/** A row's height: the same for every row, or worked out from the item. */
export type RowHeight<T> = number | ((item: T) => number | undefined);

/**
 * How high an item was when it was last drawn, and at which width. Kept with the item, not with the
 * list: a page that is left and opened again has the same rows in the same places.
 */
const seen = new WeakMap<object, Seen>();

interface Seen {
  readonly px: number;
  readonly width: number;
  readonly fonts: number;
  /** When it took the place of another item, whose height this is. */
  readonly since?: number;
}

/** A row that keeps changing out of sight, as an answer being written, is drawn to be measured when it stops for this long. */
export const SETTLE_MS = 500;

export function drawnAt(item: unknown, px: number, width: number): void {
  if (typeof item === "object" && item !== null) seen.set(item, { px, width, fonts: fontsVersion() });
}

/**
 * Browsers scroll by whole px. With rows of 43.3px what is in view would shift by the rest each time a row above it is
 * measured. So the room of a row is whole; what a browser adds in calculating is no px of its own.
 */
export const whole = (px: number): number => Math.ceil(px - 0.05);

/** What a row counts for as long as nothing is known of any. */
export const ESTIMATE = 80;
/** So many known rows say how high the others usually are. */
const ENOUGH = 50;

// A zero byte means an exact height. Only a skipped row still needs to be asked.
const UNKNOWN = 1;
const SKIPPED = 2;

/** The rows' heights at one width, as far as they are known without drawing them. */
export class Heights<T> {
  private readonly objects = new WeakMap<object, number | undefined>();
  private readonly others = new Map<T, number | undefined>();
  private sum = 0;
  private count = 0;
  /** Outside this range each row gave a height. A DOM measurement alone can go stale. */
  private pending: { items: readonly T[]; first: number; end: number; dynamic: Uint8Array | undefined } | undefined;
  /** An interrupted pass can continue at the same distance from the reader. */
  private paused:
    | {
        items: readonly T[];
        from: number;
        distance: number;
        downFirst: boolean;
        low: number;
        high: number;
        dynamic: Uint8Array | undefined;
      }
    | undefined;
  /** The average, from when all were asked: many rows go by it, and would all move with every new one. */
  private usual: number | undefined;

  constructor(
    private readonly height: RowHeight<T> | undefined,
    private readonly width: number,
    private readonly estimate?: number,
  ) {}

  private store(item: T): Pick<Map<unknown, number | undefined>, "has" | "get" | "set"> {
    return typeof item === "object" && item !== null
      ? (this.objects as unknown as Map<unknown, number | undefined>)
      : this.others;
  }

  /** The height the item gives itself; undefined if it gives none, or was not asked yet. */
  given(item: T): number | undefined {
    return typeof this.height === "number" ? this.height : this.store(item).get(item);
  }

  asked(item: T): boolean {
    return typeof this.height !== "function" || this.store(item).has(item);
  }

  /** Whether `size` is a better answer than what was measured at another width. */
  knows(item: T): boolean {
    return !this.asked(item) || this.given(item) !== undefined || this.wasDrawnHere(item);
  }

  private wasDrawnHere(item: T): boolean {
    const last = typeof item === "object" && item !== null ? seen.get(item) : undefined;
    return last !== undefined && last.width === this.width && last.fonts === fontsVersion();
  }

  /** What the row counts for until it is drawn, in whole px: its own height, or else a guess. */
  size(item: T): number {
    return whole(this.guess(item));
  }

  private guess(item: T): number {
    const given = this.given(item);
    if (given !== undefined) return given;
    const before = typeof item === "object" && item !== null ? seen.get(item)?.px : undefined;
    if (before !== undefined) return before;
    // Not asked yet, or it cannot tell and nobody else did: most likely as high as those that are known.
    if (this.count > 0 && (this.estimate === undefined || !this.asked(item)))
      return this.usual ?? this.sum / this.count;
    return this.estimate ?? ESTIMATE;
  }

  /** An item that changed counts for as much as before, until it is measured or gives its height itself. */
  carry(before: T, now: T): void {
    if (typeof before !== "object" || before === null || typeof now !== "object" || now === null) return;
    const px = this.given(before) ?? seen.get(before)?.px;
    if (px !== undefined && !seen.has(now))
      seen.set(now, { px, width: 0, fonts: fontsVersion(), since: performance.now() });
  }

  /** Whether the row will be as high as `size` says. A row that has to be drawn is, once it was at this width. */
  private sure(item: T, state: number | undefined): boolean {
    return (
      (state !== UNKNOWN && this.given(item) !== undefined) ||
      typeof item !== "object" ||
      item === null ||
      this.wasDrawnHere(item)
    );
  }

  /**
   * The next rows that have to be drawn to know how high they are, those next to `from` first. `later`:
   * others will have to be, but have just changed.
   */
  unsure(items: readonly T[], from: number, count: number): { rows: number[]; later: boolean } {
    const rows: number[] = [];
    let later = false;
    if (typeof this.height !== "function") return { rows, later };
    const pending = this.pending?.items === items ? this.pending : undefined;
    const first = pending?.first ?? 0;
    const end = pending?.end ?? items.length;
    if (first >= end) return { rows, later };
    const settled = performance.now() - SETTLE_MS;
    const look = (index: number): void => {
      const state = pending?.dynamic?.[index];
      if (state === 0) return;
      const item = items[index];
      if (item === undefined || this.sure(item, state)) return;
      if ((seen.get(item as object)?.since ?? settled) > settled) later = true;
      else rows.push(index);
    };
    const start = Math.max(first - 1, Math.min(from, end - 1));
    for (let up = start, down = start + 1; (up >= first || down < end) && rows.length < count; up--, down++) {
      if (up >= first) look(up);
      if (down < end) look(down);
    }
    return { rows, later };
  }

  /**
   * Asks the items for their heights, those next to `from` first, and stops when `ms` are used up, but not before one
   * was asked. Those that are `isMeasured` need no answer now, and are asked by a later call.
   * Returns whether all are known.
   */
  fill(items: readonly T[], from: number, ms: number, isMeasured?: (item: T) => boolean): boolean {
    const { height } = this;
    if (typeof height !== "function") return true;
    const until = performance.now() + ms;
    // Reuse exact heights on both sides of an edit, including rows shifted by a prepend.
    const prior = this.pending;
    let first = 0;
    let end = items.length;
    if (prior) {
      const before = prior.items;
      while (first < prior.first && first < end && before[first] === items[first]) first++;
      let tail = before.length;
      while (tail > prior.end && end > first && before[tail - 1] === items[end - 1]) {
        tail--;
        end--;
      }
    }
    const resume = this.paused?.items === items && this.paused.from === from ? this.paused : undefined;
    this.paused = undefined;
    let low = resume?.low ?? items.length;
    let high = resume?.high ?? 0;
    // From the second dynamic row on, keep a byte per row so background
    // passes skip exact heights between them without a WeakMap lookup.
    let dynamic = resume?.dynamic;
    let firstState = UNKNOWN;
    const uncertain = (index: number, state = UNKNOWN) => {
      if (dynamic) dynamic[index] = state;
      else if (high > 0) {
        dynamic = new Uint8Array(items.length);
        dynamic[low] = firstState;
        dynamic[index] = state;
      } else firstState = state;
      low = Math.min(low, index);
      high = Math.max(high, index + 1);
    };
    let asked = 0;
    let skipped = false;
    const ask = (index: number): boolean => {
      const item = items[index]!;
      if (prior?.dynamic && prior.items[index] === item) {
        const state = prior.dynamic[index];
        if (state === 0) return true;
        if (state === UNKNOWN) {
          uncertain(index);
          return true;
        }
      }
      const store = this.store(item);
      if (store.get(item) !== undefined) return true;
      if (store.has(item)) {
        uncertain(index);
        return true;
      }
      if (isMeasured?.(item)) {
        skipped = true;
        uncertain(index, SKIPPED);
        return true;
      }
      // After every one: a single long answer can take all of the time.
      if (asked > 0 && performance.now() > until) return false;
      asked++;
      const given = height(item);
      store.set(item, given);
      if (given !== undefined) {
        this.sum += given;
        this.count++;
      } else uncertain(index);
      return true;
    };
    const start = Math.max(first - 1, Math.min(from, end - 1));
    const pause = (distance: number, downFirst: boolean): false => {
      // A mounted row may have left the screen by the next pass and need asking then.
      if (!skipped) this.paused = { items, from, distance, downFirst, low, high, dynamic };
      return false;
    };
    let downFirst = resume?.downFirst ?? false;
    for (let distance = resume?.distance ?? 0; ; distance++) {
      const up = start - distance;
      const down = start + distance + 1;
      if (up < first && down >= end) break;
      if (!downFirst && up >= first && !ask(up)) return pause(distance, false);
      if (down < end && !ask(down)) return pause(distance, true);
      downFirst = false;
    }
    this.pending = { items, first: low, end: high, dynamic };
    if (this.count >= ENOUGH) this.usual ??= this.sum / this.count;
    return true;
  }
}

/** Whether two items say the same: the same fields with the same values. */
function same(a: unknown, b: unknown): boolean {
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  const names = Object.keys(a);
  return (
    names.length === Object.keys(b).length &&
    names.every((name) => Object.hasOwn(b, name) && Object.is(a[name as never], b[name as never]))
  );
}

/**
 * The new items, with the old object in the place of a new one that says the same. So items may be put
 * together anew with every render: only those that changed are drawn and asked for their height again.
 * `replaced` hears of those.
 */
export function steady<T>(
  before: readonly T[],
  now: readonly T[],
  keyOf: (item: T) => Key,
  replaced?: (before: T, now: T) => void,
): readonly T[] {
  if (before === now || before.length === 0) return now;
  // Appending, prepending and editing a single row leave most references in place.
  let start = 0;
  const common = Math.min(before.length, now.length);
  while (start < common && before[start] === now[start]) start++;
  let end = 0;
  while (end < common - start && before[before.length - end - 1] === now[now.length - end - 1]) end++;
  if (start + end === common) return now;

  // Only a change of order needs an index. Keys are unique, so everything
  // already matched (including the tail) can stay out of it.
  let old: Map<Key, T> | undefined;
  let items: T[] | undefined;
  let changed = now.length !== before.length;
  for (let i = start; i < now.length - end; i++) {
    const item = now[i]!;
    if (item === before[i]) continue;
    if (!old && i >= before.length - end) break;
    const key = keyOf(item);
    if (!old && key !== keyOf(before[i]!)) {
      // Filtering or sorting existing rows needs no key lookup for the rest.
      if (i === start && now.length <= before.length) {
        const known = new Set(before.slice(start, before.length - end));
        let j = start;
        while (j < now.length - end && known.has(now[j]!)) j++;
        if (j === now.length - end) return now;
      }
      old = new Map();
      for (let j = i; j < before.length - end; j++) old.set(keyOf(before[j]!), before[j]!);
    }
    const last = old ? old.get(key) : before[i];
    if (last !== undefined && last !== item) {
      if (same(last, item)) (items ??= now.slice())[i] = last;
      else replaced?.(last, item);
    }
    changed ||= (items ?? now)[i] !== before[i];
  }
  return changed ? (items ?? now) : before;
}

/** Where `key` is now, looking around where it was. -1 if it is gone. */
export function indexOfKey(count: number, keyAt: (index: number) => Key, key: Key, near = 0): number {
  for (let up = Math.min(near, count - 1), down = up + 1; up >= 0 || down < count; up--, down++) {
    if (up >= 0 && keyAt(up) === key) return up;
    if (down < count && keyAt(down) === key) return down;
  }
  return -1;
}

/** Filtering may remove or clip the top option. Keep the first fully visible survivor in place.
 * When that is the top row itself, the engine already holds it. */
export function survivingOption(
  before: readonly { key: Key; start: number; end: number }[],
  view: { startIndex: number; endIndex: number },
  top: number,
  height: number,
  find: (key: Key, near: number) => number,
): { index: number; top: number } | undefined {
  for (let i = view.startIndex; i <= view.endIndex; i++) {
    const was = before[i];
    if (!was || was.end > top + height) break;
    if (was.start < top) continue;
    const index = find(was.key, i);
    if (index >= 0) return i === view.startIndex ? undefined : { index, top: was.start - top };
  }
  return undefined;
}

/**
 * Whether the first row in view and another one that was there, or just beside it, are the other way round now: one of
 * them was dragged past the other. Rows that come and go do not count, nor one that was moved past them out of view.
 */
export function movedInView<T>(
  before: readonly T[],
  now: readonly T[],
  view: { startIndex: number; endIndex: number },
  keyOf: (item: T) => Key,
): boolean {
  const { startIndex: first, endIndex: last } = view;
  if (before === now || before[first] === undefined) return false;
  const placeOf = (index: number, near: number): number =>
    indexOfKey(now.length, (i) => keyOf(now[i]!), keyOf(before[index]!), Math.max(0, near));
  const place = placeOf(first, first);
  if (place < 0 || place === first) return false;
  for (let i = Math.max(0, first - 1); i <= Math.min(last + 1, before.length - 1); i++) {
    const other = placeOf(i, place + i - first);
    if (other >= 0 && Math.sign(other - place) !== Math.sign(i - first)) return true;
  }
  return false;
}

/** The rows from one to the other, both included; only these two when there are more than `most`. */
export function between(ends: readonly number[], most: number): readonly number[] {
  const [first, last] = [Math.min(...ends), Math.max(...ends)];
  if (first < 0 || ends.length < 2 || last - first >= most) return ends;
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

/** So many rows may stay a little longer than they are needed. */
const LEFT = 3;

/**
 * The rows to draw: those in view, as many as fill `ahead` px on either side, and the `kept` ones. Of a list that is out
 * of view the row next to it counts as in view, and `ahead` is what is left of it at that row: with none, none is drawn.
 *
 * `before`: those that are drawn. It is these, the same array, until another one is needed or some more have to go: in a
 * scroll a row that goes does so together with the next one that comes, and not in a redraw of its own.
 */
export function rowsToDraw(
  view: { startIndex: number; endIndex: number; count: number },
  sizeAt: (index: number) => number,
  ahead: number,
  kept: readonly number[] = [],
  before: readonly number[] = [],
): readonly number[] {
  let first = view.startIndex;
  let last = view.endIndex;
  for (let room = ahead; first > 0 && room > 0;) room -= Math.max(1, sizeAt(--first));
  for (let room = ahead; last < view.count - 1 && room > 0;) room -= Math.max(1, sizeAt(++last));
  const used = kept.filter((i) => i >= 0 && i < view.count);
  if (ahead > 0 && before.length > 0) {
    const [from, to] = [before[0]!, before.at(-1)!];
    // Without a gap, as one before a row that was only kept.
    const isWhole = to - from === before.length - 1;
    const left = before.length - (last - first + 1);
    if (isWhole && from <= first && to >= last && left <= LEFT && used.every((i) => i >= from && i <= to))
      return before;
  }
  const rows = ahead > 0 ? Array.from({ length: last - first + 1 }, (_, i) => first + i) : [];
  const more = used.filter((i) => rows.length === 0 || i < first || i > last);
  return more.length > 0 ? [...new Set([...rows, ...more])].sort((a, b) => a - b) : rows;
}

/**
 * Where a row begins from the top of the view, for one that is now `sizeNow` high in a list `widthNow` wide: at another
 * width the reader is as far into it as before. At the same one what it grew by came below them.
 */
export const topAt = (
  { top, size, width }: { top: number; size?: number; width?: number },
  sizeNow: number,
  widthNow: number,
): number => (top < 0 && size && width !== widthNow ? (top * sizeNow) / size : top);
