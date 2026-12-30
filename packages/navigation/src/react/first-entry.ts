import type { BrowserInfo } from "@veynode/keyboard/window";
import { swipesFromAnywhere } from "../browser";
import type { Navigator } from "../navigator";

/** As far from the edge as a finger may begin iOS's own swipe, and a little more. */
const EDGE = 28;

/**
 * An app on an iPhone's home screen has iOS's own swipe from the edge too, wherever the page lets a touch be: on the
 * list, on a field, on a dialog. What is before the app's first entry is of a page that was loaded earlier, as each
 * press on a notification loads a new one: that swipe would start the whole app again. So it is held off there. Further
 * on it stays in the app, and closes a dialog for example.
 */
export function holdFirstEntry(navigator: Navigator): () => void {
  if (!swipesFromAnywhere(window.navigator as BrowserInfo)) return () => {};
  let from: { readonly x: number; readonly y: number } | undefined;
  const onStart = ({ touches: [finger, second] }: TouchEvent): void => {
    from = finger && !second && finger.clientX <= EDGE ? { x: finger.clientX, y: finger.clientY } : undefined;
  };
  const onMove = (e: TouchEvent): void => {
    const finger = e.touches[0];
    if (!from || !finger || !e.cancelable) return;
    const dx = finger.clientX - from.x;
    // iOS takes one that goes down a good deal as well.
    if (dx > 0 && dx > Math.abs(finger.clientY - from.y) / 2) e.preventDefault();
  };
  // Only while it is needed: a scroll has to wait for a listener that is not passive.
  let isHeld = false;
  const look = (): void => {
    const isFirst = navigator.getState().index === 0;
    if (isFirst === isHeld) return;
    isHeld = isFirst;
    if (isFirst) {
      document.addEventListener("touchstart", onStart, { passive: true, capture: true });
      document.addEventListener("touchmove", onMove, { passive: false, capture: true });
    } else {
      document.removeEventListener("touchstart", onStart, { capture: true });
      document.removeEventListener("touchmove", onMove, { capture: true });
      from = undefined;
    }
  };
  look();
  const unsubscribe = navigator.subscribe(look);
  return () => {
    unsubscribe();
    document.removeEventListener("touchstart", onStart, { capture: true });
    document.removeEventListener("touchmove", onMove, { capture: true });
  };
}
