import { isTextEntry } from "@veynode/keyboard";
import { type BrowserInfo, onIos } from "@veynode/keyboard/window";
import type { Entry } from "../match";

/** A finger that scrolls has mostly moved by then: no page is built for it. */
const PRESS_MS = 40;
/** A mouse does not scroll by pressing. The link is drawn as pressed first. */
const MOUSE_PRESS_MS = 10;
const NONE: readonly Entry[] = [];
/** So far a finger moves in a tap. The browser takes it for a scroll later than this. */
const SLOP = 4;
/** The click comes right after the finger is lifted. If none has come by then, the page goes again. */
const CLICK_MS = 500;
/** A finger that comes down this soon after the last scroll event holds a list that still glides. */
const GLIDE_MS = 150;

/**
 * The stack behind a link that is being pressed (see `prepare` of `Link`). The view builds its page out of sight, in the
 * time the finger takes to lift, so that it only has to be shown on the click.
 *
 * On iOS the click is sent from here as the finger lifts: Safari sees that the page has changed under it, takes the
 * change for a menu that opens on hover, and holds its own click back for 32ms.
 */
export class Ahead {
  #stack = NONE;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #unlisten = (): void => {};
  #scrolledAt = Number.NEGATIVE_INFINITY;
  readonly #listeners = new Set<() => void>();

  get = (): readonly Entry[] => this.#stack;
  subscribe = (listener: () => void): (() => void) => {
    if (this.#listeners.size === 0) window.addEventListener("scroll", this.#onScroll, { capture: true, passive: true });
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
      if (this.#listeners.size === 0) window.removeEventListener("scroll", this.#onScroll, { capture: true });
    };
  };
  #onScroll = (): void => {
    this.#scrolledAt = performance.now();
  };

  press(
    stack: readonly Entry[],
    at: { readonly clientX: number; readonly clientY: number; readonly pointerType: string },
  ): void {
    this.#unlisten();
    this.#showIn(at.pointerType === "mouse" ? MOUSE_PRESS_MS : PRESS_MS, stack);
    // Such a finger only stops the list, and Safari sends no click for it.
    // A field that is typed in is left through the browser's own click.
    const clicks =
      onIos(window.navigator as BrowserInfo) &&
      performance.now() - this.#scrolledAt > GLIDE_MS &&
      !isTextEntry(document.activeElement);
    // The last to hear of it: whoever had another use for this touch has prevented it by then.
    const touched = (e: TouchEvent): void => {
      window.removeEventListener("touchend", touched);
      if (e.defaultPrevented || !e.cancelable || e.touches.length > 0) return;
      e.preventDefault();
      const { clientX, clientY } = at;
      const click = new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1, clientX, clientY });
      e.target?.dispatchEvent(click);
    };
    const lifted = (): void => {
      end(CLICK_MS);
      // Its `touchend` is the next event of all.
      if (!clicks) return;
      window.addEventListener("touchend", touched, { passive: false });
      setTimeout(() => window.removeEventListener("touchend", touched), PRESS_MS);
    };
    const cancelled = (): void => end(0);
    const moved = (e: PointerEvent): void => {
      if (Math.hypot(e.clientX - at.clientX, e.clientY - at.clientY) > SLOP) cancelled();
    };
    const end = (ms: number): void => {
      this.#unlisten();
      this.#showIn(ms, NONE);
    };
    this.#unlisten = () => {
      window.removeEventListener("pointerup", lifted, true);
      window.removeEventListener("pointercancel", cancelled, true);
      window.removeEventListener("pointermove", moved, true);
    };
    window.addEventListener("pointerup", lifted, true);
    window.addEventListener("pointercancel", cancelled, true);
    window.addEventListener("pointermove", moved, true);
  }

  #showIn(ms: number, stack: readonly Entry[]): void {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      if (this.#stack === stack) return;
      this.#stack = stack;
      for (const listener of this.#listeners) listener();
    }, ms);
  }
}
