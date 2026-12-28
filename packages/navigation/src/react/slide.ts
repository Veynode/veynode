/**
 * Two pages moving over each other, as iOS moves them: the one in front comes from the side (or from below, a `cover`),
 * the one behind goes along by less and is darker the more it is covered.
 *
 * All of it is `transform` and `opacity` in keyframes, which the browser moves without the page's own thread. The spring
 * is sampled into them: with a `linear()` easing Safari would animate on that thread.
 */
import { type BrowserInfo, onIos } from "@veynode/keyboard/window";
import { type Move, placesFrom, springTo } from "../spring";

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
  /** For how many milliseconds the page's own thread still moves it, and should have nothing else to do. */
  ownFor(): number;
  stop(): void;
}

const across = (place: number, cover: boolean): string =>
  `translate${cover ? "Y" : "X"}(${+(place * 100).toFixed(3)}%)`;
const behindAt = (place: number): number => -BEHIND * (1 - place);
const shadeAt = (place: number): number => SHADE * (1 - place);

/**
 * The shade lies between the two, and the page in front has the corners of the screen while it is off its place. Each is
 * a layer of its own from the first move of a finger on: Safari would paint both pages with every move, and make the
 * layers as the finger lets go, which took the first frame of the way out.
 */
function dress({ front, behind, shade, cover }: Layers, depth: number): void {
  for (const el of [front, ...behind]) el.style.willChange = "transform";
  front.style.borderRadius = cover ? "" : "var(--stack-corner, 0px)";
  if (!shade || cover) return;
  shade.style.zIndex = `${Math.max(0, depth - 1)}`;
  shade.style.visibility = "visible";
}

/** Puts the pages where the finger is. */
export function place(layers: Layers, depth: number, at: number, behind = behindAt(at)): void {
  dress(layers, depth);
  layers.front.style.transform = across(at, layers.cover);
  if (layers.cover) return;
  for (const el of layers.behind) el.style.transform = across(behind, false);
  if (layers.shade) layers.shade.style.opacity = `${shadeAt(at)}`;
}

/** Takes all of that off again. */
export function undress({ front, behind, shade }: Layers): void {
  front.style.borderRadius = "";
  for (const el of [front, ...behind]) el.style.transform = el.style.willChange = "";
  if (shade) shade.style.cssText = SHADE_AT_REST;
}

export const SHADE_AT_REST =
  "position:absolute;inset:0;background:#000;opacity:0;visibility:hidden;pointer-events:none;z-index:0";

/**
 * On iOS the system moves the pages, and hears of it some 45ms after the clock of the move has begun: the first frame
 * seen was half way across. So long a page from rest waits at its beginning, which is no later than it was seen before.
 * One that a finger lets go of cannot wait: it stood still for that long and then jumped by a quarter of the screen. The
 * page's own thread moves it on meanwhile, as it did under the finger.
 */
const HANDED_OVER_MS = 60;
/** What the page's own thread draws is seen a frame later than what the system does. */
const SEEN_LATER_MS = 1000 / 60;

/** Moves the page in front `to` its place (0) or off the screen (1). It holds there until `stop`. */
export function slide(
  layers: Layers,
  depth: number,
  to: 0 | 1,
  start: { readonly place: number; readonly speed: number; readonly behind?: number | undefined },
): Slide {
  const { front, behind, shade, cover } = layers;
  const move: Move = springTo(start.place, to, start.speed);
  const delay = onIos(window.navigator as BrowserInfo) ? HANDED_OVER_MS : 0;
  const waits = start.speed === 0 && start.place === 1 - to;
  /** The part of the move that the page's own thread does. */
  const own = waits ? 0 : Math.min(delay, move.duration);
  const places = placesFrom(move, own);
  const run = (el: HTMLElement, frame: (place: number) => Keyframe): Animation =>
    el.animate(places.map(frame), {
      duration: Math.max(1, move.duration - own),
      delay,
      easing: "linear",
      // Before it begins, what the page's own thread writes counts.
      fill: own > 0 ? "forwards" : "both",
    });

  const first = start.behind ?? behindAt(start.place);
  const way = to - start.place;
  const backAt = (at: number): number =>
    way === 0 ? behindAt(to) : first + ((behindAt(to) - first) * (at - start.place)) / way;
  const put = (at: number): void => place(layers, depth, at, backAt(at));

  if (own > 0) put(start.place);
  else dress(layers, depth);
  const lead = run(front, (at) => ({ transform: across(at, cover) }));
  const animations = [lead];
  if (!cover) {
    for (const el of behind) animations.push(run(el, (at) => ({ transform: across(backAt(at), false) })));
    if (shade) animations.push(run(shade, (at) => ({ opacity: shadeAt(at) })));
  }
  // Both parts go by one clock. By itself an animation begins a frame later, and the time Safari gives a frame is up to
  // a frame old.
  const began = performance.now();
  if (own > 0) for (const a of animations) a.startTime = began;
  const finished = Promise.all(animations.map((a) => a.finished));
  finished.catch(() => {}); // stopped by the next move
  const now = () => move.at(Number(lead.currentTime ?? 0) - (waits ? delay : 0));
  let frame = 0;
  const go = (): void => {
    const gone = performance.now() - began;
    if (gone >= own) return;
    put(move.at(gone + SEEN_LATER_MS).place);
    frame = requestAnimationFrame(go);
  };
  if (own > 0) frame = requestAnimationFrame(go);
  return {
    ...layers,
    to,
    finished,
    now,
    placeOf: (el) => (el === front ? now().place : behind.includes(el) ? backAt(now().place) : undefined),
    ownFor: () => Math.max(0, own - (performance.now() - began)),
    stop: () => {
      cancelAnimationFrame(frame);
      for (const a of animations) a.cancel();
      undress(layers);
    },
  };
}
