/**
 * Two pages moving over each other, as iOS moves them: the one in front comes from the side (or from below, a `cover`),
 * the one behind goes along by less and is darker the more it is covered.
 *
 * All of it is `transform` and `opacity` in keyframes, which the browser moves without the page's own thread. The spring
 * is sampled into them: with a `linear()` easing Safari would animate on that thread.
 */
import { type BrowserInfo, onIos } from "@veynode/keyboard/window";
import { type Move, springTo } from "../spring";

/** How far the page behind goes, as a share of its width, and how dark it gets. */
const BEHIND = 0.3;
const SHADE = 0.1;

export interface Layers {
  readonly front: HTMLElement;
  readonly behind: readonly HTMLElement[];
  readonly shade: HTMLElement | null;
  readonly cover: boolean;
}

export interface Slide extends Layers {
  readonly to: 0 | 1;
  readonly finished: Promise<unknown>;
  /** Where the page in front is now, and how fast. */
  now(): { readonly place: number; readonly speed: number };
  /** Where a page of it is now, or `undefined` for one that is not in it. */
  placeOf(el: HTMLElement): number | undefined;
  stop(): void;
}

const across = (place: number, cover: boolean): string =>
  `translate${cover ? "Y" : "X"}(${+(place * 100).toFixed(3)}%)`;
const behindAt = (place: number): number => -BEHIND * (1 - place);
const shadeAt = (place: number): number => SHADE * (1 - place);

/** The shade lies between the two, and the page in front has the corners of the screen while it is off its place. */
function dress({ front, shade, cover }: Layers, depth: number): void {
  front.style.borderRadius = cover ? "" : "var(--stack-corner, 0px)";
  if (!shade || cover) return;
  shade.style.zIndex = `${Math.max(0, depth - 1)}`;
  shade.style.visibility = "visible";
}

/** Puts the pages where the finger is. */
export function place(layers: Layers, depth: number, at: number): void {
  dress(layers, depth);
  layers.front.style.transform = across(at, layers.cover);
  if (layers.cover) return;
  for (const el of layers.behind) el.style.transform = across(behindAt(at), false);
  if (layers.shade) layers.shade.style.opacity = `${shadeAt(at)}`;
}

/** Takes all of that off again. */
export function undress({ front, behind, shade }: Layers): void {
  front.style.transform = front.style.borderRadius = "";
  for (const el of behind) el.style.transform = "";
  if (shade) shade.style.cssText = SHADE_AT_REST;
}

export const SHADE_AT_REST =
  "position:absolute;inset:0;background:#000;opacity:0;visibility:hidden;pointer-events:none;z-index:0";

/**
 * On iOS the system moves the pages, and hears of it some 45ms after the clock of the move has begun: the first frame
 * seen was half way across. So long a page from rest waits at its beginning, which is no later than it was seen before.
 */
const HANDED_OVER_MS = 60;

/** Moves the page in front `to` its place (0) or off the screen (1). It holds there until `stop`. */
export function slide(
  layers: Layers,
  depth: number,
  to: 0 | 1,
  start: { readonly place: number; readonly speed: number; readonly behind?: number | undefined },
): Slide {
  const { front, behind, shade, cover } = layers;
  const move: Move = springTo(start.place, to, start.speed);
  const delay = start.speed === 0 && onIos(window.navigator as BrowserInfo) ? HANDED_OVER_MS : 0;
  const run = (el: HTMLElement, frame: (gone: number) => Keyframe): Animation =>
    el.animate(move.steps.map(frame), { duration: move.duration, delay, easing: "linear", fill: "both" });
  const between = (from: number, end: number) => (gone: number) => from + (end - from) * gone;

  dress(layers, depth);
  const x = between(start.place, to);
  const lead = run(front, (gone) => ({ transform: across(x(gone), cover) }));
  const animations = [lead];
  if (!cover) {
    const back = between(start.behind ?? behindAt(start.place), behindAt(to));
    for (const el of behind) animations.push(run(el, (gone) => ({ transform: across(back(gone), false) })));
    if (shade) animations.push(run(shade, (gone) => ({ opacity: shadeAt(x(gone)) })));
  }
  const finished = Promise.all(animations.map((a) => a.finished));
  finished.catch(() => {}); // stopped by the next move
  const now = () => move.at(Number(lead.currentTime ?? 0) - delay);
  return {
    ...layers,
    to,
    finished,
    now,
    placeOf: (el) => (el === front ? now().place : behind.includes(el) ? behindAt(now().place) : undefined),
    stop: () => {
      for (const a of animations) a.cancel();
      undress(layers);
    },
  };
}
