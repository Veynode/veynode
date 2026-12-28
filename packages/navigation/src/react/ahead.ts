import { isTextEntry } from "@veynode/keyboard";
import { type BrowserInfo, onIos } from "@veynode/keyboard/window";
import type { Entry } from "../match";

/** A finger that scrolls has mostly moved by then: no page is built for it. */
const PRESS_MS = 40;
/** So far a finger moves in a tap. The browser takes it for a scroll later than this. */
const SLOP = 4;
/** The click comes right after the finger is lifted. If none has come by then, the page goes again. */
const CLICK_MS = 500;
/** A finger that comes down this soon after the last scroll event holds a list that still glides. */
const GLIDE_MS = 150;

/**
 * The page behind a link that is being pressed (see `prepare` of `Link`). `StackView` builds it out of sight, in the
 * time the finger takes to lift, so that it only has to slide in on the click.
 *
 * On iOS the click is sent from here as the finger lifts: Safari sees that the page has changed under it, takes the
 * change for a menu that opens on hover, and holds its own click back for 32ms.
 */
export class Ahead {
  #entry: Entry | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #unlisten = (): void => {};
  #scrolledAt = Number.NEGATIVE_INFINITY;
  readonly #listeners = new Set<() => void>();

  get = (): Entry | undefined => this.#entry;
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

  press(entry: Entry, at: { readonly clientX: number; readonly clientY: number }): void {
    this.#unlisten();
    this.#showIn(PRESS_MS, entry);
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
      this.#showIn(ms, undefined);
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

  #showIn(ms: number, entry: Entry | undefined): void {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      if (this.#entry === entry) return;
      this.#entry = entry;
      for (const listener of this.#listeners) listener();
    }, ms);
  }
}
