import { $ } from "./dom";

/** How far the page is through a scene, from 0 to 1. */
export const through = (box: DOMRect) =>
  box.height > innerHeight * 1.25
    ? -box.top / (box.height - innerHeight)
    : (innerHeight * 0.75 - box.top) / (box.height * 0.85);
export const isSeen = (box: DOMRect) => box.top < innerHeight && box.bottom > 0;

/** A part of the page that moves with the scroll. `draw` gets where it is, before anything was written. */
export type Scene = { el: HTMLElement; draw: (box: DOMRect, now: number) => void };

let isDirty = true;
/** Has the loop go on, if it rests. */
export let wake = () => {};
export const redraw = () => {
  isDirty = true;
  wake();
};

/** What has a weight comes a little after the scroll. Gives where it is now, on its way to `to`. */
export function makeWeight(ms: number) {
  let [at, drawn] = [0, 0];
  return (to: number, now: number) => {
    // Somebody may be further down already when the script comes.
    if (!drawn) at = to;
    const since = Math.min(now - drawn, 50);
    drawn = now;
    at += (to - at) * (1 - Math.exp(-since / ms));
    if (Math.abs(to - at) < 0.0008) at = to;
    else redraw();
    return at;
  };
}

/** Safari's bars come and go without a word, and what is pinned moves with them: so often it is looked where all is. */
const LOOK_MS = 400;

/** `between`: for what moves while the page stands still. Without any, or once it says that nothing does, the loop rests. */
export function startLoop(scenes: Scene[], between: (now: number) => boolean = () => false) {
  const pins = scenes.map(({ el }) => (el.classList.contains("scene") ? $(".pin", el) : undefined));
  let [drawn, asked, look] = [0, 0, 0];
  wake = () => void (asked ||= requestAnimationFrame(frame));
  for (const type of ["scroll", "resize", "demo-used"]) addEventListener(type, redraw, { passive: true });
  // The font and the pictures come later than this, and move what is under them.
  new ResizeObserver(redraw).observe(document.body);
  void document.fonts.ready.then(redraw);

  function frame(now: number) {
    asked = 0;
    clearTimeout(look);
    if (now - drawn > LOOK_MS) isDirty = true;
    if (!isDirty) {
      if (between(now)) wake();
      else look = window.setTimeout(redraw, LOOK_MS);
      return;
    }
    isDirty = false;
    drawn = now;
    // All is read before anything is written, so that the page is laid out once.
    const h = innerHeight;
    const boxes = scenes.map(({ el }) => el.getBoundingClientRect());
    boxes.forEach((box, n) => {
      // Pinned only while it has to be: see .pin in styles.css.
      pins[n]?.classList.toggle("before", box.top > h * 0.25);
      pins[n]?.classList.toggle("past", box.bottom < h * 0.75);
    });
    scenes.forEach(({ draw }, n) => draw(boxes[n]!, now));
    wake();
  }
  wake();
}
