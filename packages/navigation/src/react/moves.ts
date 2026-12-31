import type { Navigator, StackState } from "../navigator";

/** No frame comes in a window that is not shown. */
const NO_FRAME_MS = 100;

/**
 * Whether the view has set this move going, and then for how many milliseconds the page's own thread moves the pages.
 * React would hold them up.
 */
type Begin = (next: StackState) => number | undefined;

/**
 * The navigator's state as the views see it. Where the pages of a move are there already, the view may set them going
 * first (`beginWith`), and React hears of the move once that is on the screen: drawing the app anew takes many frames on a
 * phone, and a page that is on its way is moved on by the browser meanwhile.
 */
export class Moves {
  #begin: Begin | undefined;
  readonly #navigator: Navigator;
  readonly #listeners = new Set<() => void>();
  #state: StackState | undefined;
  #unlisten = (): void => {};
  #drop: (() => void) | undefined;

  constructor(navigator: Navigator) {
    this.#navigator = navigator;
  }

  get = (): StackState => this.#state ?? this.#navigator.getState();

  /** For the view that moves the pages, until what it gives is called. */
  beginWith(begin: Begin): () => void {
    this.#begin = begin;
    return () => {
      if (this.#begin === begin) this.#begin = undefined;
    };
  }

  subscribe = (listener: () => void): (() => void) => {
    if (this.#listeners.size === 0) {
      this.#state = this.#navigator.getState();
      this.#unlisten = this.#navigator.subscribe(this.#onMove);
    }
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
      if (this.#listeners.size > 0) return;
      this.#unlisten();
      this.#drop?.();
      this.#state = undefined;
    };
  };

  #onMove = (): void => {
    const next = this.#navigator.getState();
    const waited = this.#drop !== undefined;
    this.#drop?.();
    // One move at a time is set going ahead: with another still to be drawn, the view does not know the pages.
    const busy = waited || document.hidden ? undefined : this.#begin?.(next);
    if (busy === undefined) this.#publish(next);
    else this.#afterPaint(busy, () => this.#publish(next));
  };

  #publish(next: StackState): void {
    this.#state = next;
    for (const listener of [...this.#listeners]) listener();
  }

  #afterPaint(ms: number, run: () => void): void {
    let task: ReturnType<typeof setTimeout> | undefined;
    const done = (): void => {
      this.#drop?.();
      run();
    };
    const late = setTimeout(done, NO_FRAME_MS + ms);
    const frame = requestAnimationFrame(() => (task = setTimeout(done, ms)));
    this.#drop = () => {
      cancelAnimationFrame(frame);
      clearTimeout(task);
      clearTimeout(late);
      this.#drop = undefined;
    };
  }
}
