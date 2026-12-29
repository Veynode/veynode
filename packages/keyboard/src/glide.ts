/**
 * A move of the page drawn by the browser alone. The page is laid out for where the move ends, what
 * has another place then is found by measuring, and each such part slides there by a `transform`
 * animation. No frame of it needs the page's own thread: it is as smooth while the app is busy, and
 * runs at the rate of the screen where Safari holds `requestAnimationFrame` to 60 a second.
 *
 * Only iOS needs it, so `controller.ts` gets this file by itself, and pages elsewhere never load it.
 */

import { INSET_SPACER_ATTRIBUTE } from "./attributes";

interface Place {
  readonly top: number;
  readonly bottom: number;
  /** How much of `top` is a move of the app's own under way. It goes on while the page is measured. */
  readonly glided: number;
  /** The app turns it, or moves it by its `transform`: a spinner, a sheet that opens. */
  readonly isTurning: boolean;
  /** Its own way is held before the start: a sheet that waits, unseen, for the first frame that can show it. */
  readonly isWaiting: boolean;
}
/** An `svg` is one with all that is in it. */
export type Part = HTMLElement | SVGSVGElement;
export type Places = Map<Part, Place>;

/** One part and how far from its place in the layout it starts and ends, less what its parent moves it. */
export interface Slide {
  readonly el: Part;
  readonly from: number;
  readonly to: number;
}

/** Less than this is not a move. */
const STILL = 0.3;

const keysOf = ({ effect }: Animation): string[] =>
  effect instanceof KeyframeEffect ? effect.getKeyframes().flatMap((frame) => Object.keys(frame)) : [];

/** What turns, grows or moves a part by something else than `translate`. Ours is then a `translate`, which adds to it. */
const TURNS = /^(transform|rotate|scale)$/;
const turns = (names: readonly string[]): boolean => names.some((name) => TURNS.test(name));

type Moving = ReadonlyMap<Element, readonly string[]>;

/** What the app itself animates at the moment, and which properties: a talk that follows its last words, a spinner, a sheet that closes. */
function movingNow(but: readonly Animation[]): Moving {
  const moving = new Map<Element, readonly string[]>();
  for (const animation of document.getAnimations?.() ?? []) {
    const { target, pseudoElement } = (animation.effect ?? {}) as Partial<KeyframeEffect>;
    if (!target || pseudoElement || but.includes(animation)) continue;
    // One that goes by a scroll stands still by itself, such as what holds the view as iOS moves the window (navigation).
    if (animation.timeline && animation.timeline !== document.timeline) continue;
    moving.set(target, [...(moving.get(target) ?? []), ...keysOf(animation)]);
  }
  return moving;
}

const glidedBy = (el: Element): number => {
  const y = getComputedStyle(el).translate?.split(" ")[1] ?? "";
  return (parseFloat(y) || 0) * (y.endsWith("%") ? (el as HTMLElement).offsetHeight / 100 : 1);
};

/** How far down a `matrix()` or `matrix3d()` moves. */
const movedBy = (transform = ""): number => {
  const numbers = transform
    .slice(transform.indexOf("(") + 1)
    .split(",")
    .map(parseFloat);
  return numbers[numbers.length === 16 ? 13 : 5] ?? 0;
};

const placeOf = (el: Element, moving: Moving): Place => {
  const { top, bottom } = el.getBoundingClientRect();
  const names = moving.get(el) ?? [];
  const glided = names.includes("translate") ? glidedBy(el) : 0;
  if (!turns(names)) return { top, bottom, glided, isTurning: false, isWaiting: false };
  // The box of what turns is another each time, but not its middle.
  const height = el instanceof HTMLElement ? el.offsetHeight : el.clientHeight;
  const start = (top + bottom - height) / 2;
  const moved = movedBy(getComputedStyle(el).transform);
  const isWaiting = el.getAnimations().some((way) => way.playState === "paused" && turns(keysOf(way)));
  return { top: start, bottom: start + height, glided: glided + moved, isTurning: true, isWaiting };
};

/**
 * What can be seen of the page, parents first. Only a box that reaches below `line`, where the keyboard
 * is or was, can change its size, so only the parts of such a box are looked at one by one. One that the
 * app turns or moves goes as a whole. `but`: moves that are ours, or become a part of ours.
 */
export function placesIn(root: HTMLElement, line: number, height: number, but: readonly Animation[]): Places {
  const found: Places = new Map();
  const moving = movingNow(but);
  const visit = (parent: Element): void => {
    for (const el of parent.children) {
      const isPicture = el instanceof SVGSVGElement;
      if (!isPicture && !(el instanceof HTMLElement)) continue;
      const place = placeOf(el, moving);
      if (place.bottom === place.top && getComputedStyle(el).display === "contents") visit(el);
      // A screen above and below as well: a scroll may bring that much in.
      if (place.bottom < -height || place.top > 2 * height) continue;
      if (!isPicture && el.offsetWidth === 0) continue;
      found.set(el, place);
      if (isPicture || place.bottom <= line || turns(moving.get(el) ?? [])) continue;
      if (el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) visit(el);
    }
  };
  visit(root);
  return found;
}

export function placesAgain(known: Places, but: readonly Animation[]): Places {
  const moving = movingNow(but);
  return new Map([...known.keys()].map((el) => [el, placeOf(el, moving)]));
}

/**
 * The parts that move, from what was on screen (`seen`) to where they end, in a page laid out as `laid`. A sheet that
 * opens as the keyboard goes has not set off yet, or is still behind it, below `edge`: nobody sees it change its place
 * there, and it only comes up. With the keyboard's way added it would rise too far and sink back.
 */
export function slidesBetween(seen: Places, laid: Places, end: Places, edge: number): Slide[] {
  const slides: Slide[] = [];
  const carried = new Map<Element, { from: number; to: number }>();
  for (const [el, at] of laid) {
    let parent = el.parentElement;
    while (parent && !carried.has(parent)) parent = parent.parentElement;
    const by = (parent && carried.get(parent)) ?? { from: 0, to: 0 };
    const [before, after] = [seen.get(el) as Place, end.get(el) as Place];
    const all = { from: before.top - at.top, to: after.top - at.top };
    // What it glided by itself between two looks is no move of the layout, but takes its parts along.
    const glided = { from: before.glided - at.glided, to: after.glided - at.glided };
    const own = { el, from: all.from - by.from - glided.from, to: all.to - by.to - glided.to };
    const moves = Math.abs(own.from) > STILL || Math.abs(own.to) > STILL;
    carried.set(el, moves || glided.from !== 0 || glided.to !== 0 ? all : by);
    const isBehind = at.isTurning && before.top >= edge && at.top >= edge;
    const isUnseen = (at.isWaiting || isBehind) && Math.abs(own.to) <= STILL;
    if (moves && !isUnseen) slides.push(own);
  }
  return slides;
}

/** Whether something is seen of the box itself, and not only of the parts in it that were looked at. */
function isDrawn(el: Part, known: Places): boolean {
  const { backgroundColor, backgroundImage, borderWidth } = getComputedStyle(el);
  return (
    ![...el.children].some((child) => known.has(child as Part)) ||
    [...el.childNodes].some((node) => node instanceof Text && node.data.trim()) ||
    !/^(rgba\(.*, 0\)|transparent|)(none|)[0px ]*$/.test(backgroundColor + backgroundImage + borderWidth)
  );
}

/**
 * Whether a part would slide over something it never covers at rest and that shows through it: a clear
 * bar under a list whose rows stay where they are. The list ends at the bar only once it is laid out so.
 * What keeps its side of the bar at the start and at the end does so all the way, as all go by one curve:
 * the words in the middle of an empty page. The places are all of the same parts; `short` are those with
 * the most of the keyboard.
 */
export function showsThrough(
  slides: readonly Slide[],
  seen: Places,
  laid: Places,
  end: Places,
  short: Places,
): boolean {
  const heightOf = ({ top, bottom }: Place): number => bottom - top;
  /** Whether `a` ends above `b` at the start and at the end. */
  const isAbove = (a: Part, b: Part): boolean =>
    [seen, end].every(
      (then) => (then.get(a) as Place).top + heightOf(laid.get(a) as Place) <= (then.get(b) as Place).top + 1,
    );
  return slides.some(({ el, from, to }) => {
    const mine = short.get(el);
    if (!mine || el.hasAttribute(INSET_SPACER_ATTRIBUTE)) return false;
    if (!/^rgba\(.*, 0?\.?\d*\)$|\/|transparent/.test(getComputedStyle(el).backgroundColor)) return false;
    for (const other of el.parentElement?.children ?? []) {
      if (other === el || !(other instanceof HTMLElement)) continue;
      const [tall, less] = [laid.get(other), short.get(other)];
      if (!tall || !less || heightOf(tall) <= heightOf(less) + 1) continue;
      if (less.bottom > mine.top + 1 && less.top < mine.bottom - 1) continue; // it lies over it at rest too
      const isAlong = (s: Slide): boolean =>
        s.el !== other && other.contains(s.el) && Math.abs(s.from - from) + Math.abs(s.to - to) < 1;
      if (slides.some(isAlong)) continue;
      for (const part of laid.keys())
        if (other.contains(part) && isDrawn(part, laid) && !isAbove(el, part) && !isAbove(part, el)) return true;
    }
    return false;
  });
}

/**
 * What an animation of its own may change on a part that slides: how it is painted, how wide it is, and `translate`,
 * which the browser adds to a `transform`. A talk follows its last words by one, all the time while an agent writes.
 */
const LET_BE =
  /color|shadow|opacity|outline|filter|^background|^(translate|width|offset|computedOffset|easing|composite)$/i;

/** Whether something else already sizes one of them, or moves it in both ways that there are, and leaves none to us. */
export function isBusy(slides: readonly Slide[], but: readonly Animation[]): boolean {
  return slides.some(({ el }) => {
    const others = el.getAnimations().filter((animation) => !but.includes(animation));
    if (others.some(({ effect }) => !(effect instanceof KeyframeEffect))) return true;
    const names = others.flatMap(keysOf);
    if (names.includes("translate") && turns(names)) return true;
    return names.some((name) => !LET_BE.test(name) && !TURNS.test(name));
  });
}

/** The way in of what carries a field, a sheet that has just opened. */
export interface WayIn {
  readonly animations: readonly Animation[];
  /** Has it lie where it ends, for a look. */
  readonly skip: () => void;
  /** Lets it go on from where it was. */
  readonly goOn: () => void;
}

/** Only a way up can go on as the keyboard's: what comes from the side or grows as well stays what it is. */
export function wayInOf(field: Element): WayIn {
  const ways: { animation: Animation; at: Animation["currentTime"]; end: number }[] = [];
  for (let el: Element | null = field; el; el = el.parentElement) {
    if (!getComputedStyle(el).transform.startsWith("matrix(1, 0, 0, 1, 0, ")) continue;
    for (const animation of el.getAnimations()) {
      if ((animation as Partial<CSSTransition>).transitionProperty !== "transform") continue;
      const end = Number(animation.effect?.getComputedTiming().endTime);
      if (end > 0) ways.push({ animation, at: animation.currentTime, end });
    }
  }
  return {
    animations: ways.map(({ animation }) => animation),
    // Not quite its end: there it would be over, and could not go on.
    skip: () => ways.forEach(({ animation, end }) => (animation.currentTime = end - 0.01)),
    goOn: () => ways.forEach(({ animation, at }) => (animation.currentTime = at)),
  };
}

/** What puts a part `by` px off, on top of what it has of its own. */
function offsetOf(el: Part): (by: number) => { readonly translate: string } | { readonly transform: string } {
  const { transform, translate } = getComputedStyle(el);
  const own = transform && transform !== "none" ? ` ${transform}` : "";
  const [x = "0px", y = "0px"] = translate && translate !== "none" ? translate.split(" ") : [];
  const isTurning = turns(el.getAnimations().flatMap(keysOf));
  return (by) => (isTurning ? { translate: `${x} calc(${y} + ${by}px)` } : { transform: `translateY(${by}px)${own}` });
}

/**
 * Safari hands a move to the system, which shows the first of it some 45 ms after its clock has begun. The keyboard is
 * well on its way by then, and the page would stand still under it and then jump by most of the way. So long the page's
 * own thread moves the parts, and makes up for the start that the keyboard has.
 */
const HANDED_OVER_MS = 80;
/** In which it catches up with the keyboard. Longer looks softer, but the composer is under the keyboard so long. */
const CATCH_UP_MS = 34;
/** The first picture stands until the page is laid out: it shows where the keyboard is halfway through that. */
const LAID_OUT_MS = 42;
/** What the page's own thread draws is seen a frame later than what the system does. */
const FRAME_MS = 1000 / 60;

/**
 * Starts them all after a keyboard that is `gone` ms into its move already, and has them beside it when the system takes
 * over. They hold their end until they are cancelled; `stop` ends the part of the page's own thread.
 *
 * With `layOut` the page is still laid out as it is seen, and that lays it out for the move. It takes as long as a frame
 * or two, so the first picture goes out before it, in which all is where the keyboard is by the time of the next.
 */
export function chase(
  slides: readonly Slide[],
  move: {
    readonly duration: number;
    readonly gone: number;
    readonly progress: (share: number) => number;
    readonly layOut?: () => void;
  },
): { readonly parts: Animation[]; readonly stop: () => void } {
  const { duration, progress, layOut } = move;
  const gone = Math.max(0, Math.min(move.gone, duration - HANDED_OVER_MS - FRAME_MS));
  const rest = duration - gone;
  const shareAt = (ms: number): number => {
    const caught = Math.min(1, ms / CATCH_UP_MS);
    return progress(Math.min(1, (gone + ms) / duration)) * caught * (2 - caught);
  };
  const steps = Math.ceil((rest - HANDED_OVER_MS) / FRAME_MS);
  const shares = Array.from({ length: steps + 1 }, (_, i) =>
    shareAt(HANDED_OVER_MS + ((rest - HANDED_OVER_MS) * i) / steps),
  );
  const moved = slides.map(({ el, from, to }) => {
    const at = offsetOf(el);
    const { transform, translate, transition } = el.style;
    const put = (share: number): Keyframe => at(from + (to - from) * share);
    return {
      put: (share: number) => void Object.assign(el.style, put(share), { transition: "none" }),
      putAhead: (share: number) => void Object.assign(el.style, at((to - from) * share), { transition: "none" }),
      undo: () => {
        Object.assign(el.style, { transform, translate });
        // Not at once: a transition of its own would take it for a move.
        requestAnimationFrame(() => (el.style.transition = transition));
      },
      start: () =>
        el.animate(shares.map(put), {
          duration: rest - HANDED_OVER_MS,
          delay: HANDED_OVER_MS,
          easing: "linear",
          fill: "forwards", // until it begins, what the page's own thread writes counts
        }),
    };
  });
  if (layOut) for (const { putAhead } of moved) putAhead(progress(Math.min(1, (gone + LAID_OUT_MS) / duration)));
  else for (const { put } of moved) put(shareAt(0));
  const parts = moved.map(({ start }) => start());
  // Both go by one clock. By itself an animation begins a frame later.
  const began = performance.now();
  for (const part of parts) part.startTime = began;
  let frame = 0;
  const go = (): void => {
    if (!isLaidOut) {
      isLaidOut = true;
      layOut?.();
    }
    const ms = performance.now() - began + FRAME_MS;
    // The system has it by twice that time, and what stands in the style is not seen any more.
    if (ms > 2 * HANDED_OVER_MS) return stop();
    if (ms <= HANDED_OVER_MS + FRAME_MS) for (const { put } of moved) put(shareAt(Math.min(ms, HANDED_OVER_MS)));
    frame = requestAnimationFrame(go);
  };
  let isLaidOut = !layOut;
  let isOver = false;
  const stop = (): void => {
    cancelAnimationFrame(frame);
    if (!isOver) for (const { undo } of moved) undo();
    isOver = true;
  };
  // iOS tells of the keyboard at the start of a frame: the next one to be asked for is that same one.
  frame = requestAnimationFrame(layOut ? () => (frame = requestAnimationFrame(go)) : go);
  return { parts, stop };
}

/**
 * Starts them all, `wait` ms from now, or as far into the move as it is negative. They hold their end until
 * they are cancelled. The wait is a part of the keyframes: were it a `delay`, or the animation paused
 * meanwhile, Safari would hand it to its compositor only as it sets off, and the first frames would be lost.
 */
export function slide(
  slides: readonly Slide[],
  timing: { readonly duration: number; readonly easing: string; readonly wait: number },
): Animation[] {
  const hold = Math.max(0, timing.wait);
  const duration = hold + timing.duration;
  return slides.map(({ el, from, to }) => {
    const at = offsetOf(el);
    return el.animate(
      [
        ...(hold > 0 ? [{ ...at(from), offset: 0 }] : []),
        { ...at(from), offset: hold / duration, easing: timing.easing },
        { ...at(to), offset: 1 },
      ],
      { duration, delay: Math.min(0, timing.wait), fill: "both" },
    );
  });
}

/**
 * Has them all join a keyboard that set off at `startedAt` and has gone on alone. They are first seen some `seenAfter`
 * ms after that, and stand where it is then until it is there: Safari draws the first picture by a clock that is up to
 * a frame ahead of the one for the rest, and they would leap back. They hold their end until they are cancelled.
 */
export function join(
  slides: readonly Slide[],
  move: {
    readonly duration: number;
    readonly progress: (share: number) => number;
    readonly startedAt: number;
    readonly seenAfter: number;
  },
): Animation[] {
  const { duration, progress, startedAt, seenAfter } = move;
  const steps = Math.ceil(duration / FRAME_MS);
  const shares = Array.from({ length: steps + 1 }, (_, i) =>
    progress(Math.max(i / steps, Math.min(1, seenAfter / duration))),
  );
  return slides.map(({ el, from, to }) => {
    const at = offsetOf(el);
    const part = el.animate(
      shares.map((share) => at(from + (to - from) * share)),
      { duration, easing: "linear", fill: "both" },
    );
    part.startTime = startedAt;
    return part;
  });
}
