/**
 * A tap on the status bar brings the page in front to its top, as in every app on iOS. A page is not told of the tap.
 * All that iOS does is to scroll the window up, and here the window does not scroll: what does is an area inside the
 * page. So the window rests a little way down the document, and when it goes up without a finger, that was the tap.
 */
import { isTextEntry, scrollersOf } from "@veynode/keyboard";
import { type BrowserInfo, holdWindow, onIos, seatWindow, setRoomAbove, windowPan } from "@veynode/keyboard/window";
import { reducedMotion } from "./reduced-motion";
import { TAPS } from "./taps";

/** A finger in a frame is not heard of here, and the window goes along with it once the frame is at its own top. */
function isBesideFrame(area: Element): boolean {
  return [...document.querySelectorAll("iframe")].some((frame) => {
    if (area.contains(frame) || frame.closest("[inert]")) return false;
    const box = frame.getBoundingClientRect();
    const isInWindow =
      box.width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
    return isInWindow && frame.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  });
}

/** What scrolls in the middle of the screen: the page, or the sheet over it. Of one in another, the outer. */
function areaInFront(): HTMLElement | undefined {
  for (const share of [0.5, 0.35, 0.65]) {
    const el = document.elementFromPoint(innerWidth / 2, innerHeight * share);
    if (!(el instanceof HTMLElement)) continue;
    // An area that is empty there is what was hit itself.
    const inside = el.firstElementChild instanceof HTMLElement ? el.firstElementChild : el;
    const area = scrollersOf(inside).at(-1);
    if (area) return isBesideFrame(area) ? undefined : area;
  }
  return undefined;
}

/** More screens than these are not worth flying over: a list would have to draw them all. */
const SCREENS = 4;

function toTop(): void {
  const area = areaInFront();
  if (!area || area.scrollTop <= 0) return;
  const isStill = reducedMotion();
  if (!isStill) area.scrollTop = Math.min(area.scrollTop, area.clientHeight * SCREENS);
  area.scrollTo({ top: 0, behavior: isStill ? "instant" : "smooth" });
}

/** iOS says when it is done, about a second after the window is at the top. Should it not, this is late enough. */
const DONE = 1500;

/** Right after a touch, or as a field gets the focus or loses it, it is the page that has the window moved. */
const AFTER_TOUCH = 300;
const AFTER_FOCUS = 700;
/**
 * After a step in the history iOS may put the window where it was at that entry, some 200 to 400 ms later. On an iPhone
 * the page once went up 1.07 s after the tap that closed a dialog.
 */
const AFTER_STEP = 1500;
/** What was put back iOS may undo, and more than once, as after a tap or as an app starts: that looks like a tap. */
const AFTER_PUT = 1000;
/** So long after an iPad's window got another width iOS still moves it (up to 870 ms, measured on iPadOS 27.3). */
const AFTER_WIDTH = 1500;

/** The keys of a real keyboard that scroll. */
const SCROLLS = [" ", "PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"];
/** What does something of its own with all of them, and what does with Space. */
const USES = "input, select, video, audio";
const USES_SPACE = "button, a, summary, [role]:not([tabindex='-1'])";

/** Whether a key would scroll the window, as nothing around what has the focus scrolls. */
function scrollsWindow({ key, target }: KeyboardEvent): boolean {
  if (!SCROLLS.includes(key)) return false;
  if (!(target instanceof HTMLElement) || target === document.body) return true;
  if (isTextEntry(target) || target.matches(USES) || (key === " " && target.matches(USES_SPACE))) return false;
  const inside = target.firstElementChild;
  return scrollersOf(inside instanceof HTMLElement ? inside : target).every((area) => !area.contains(target));
}

/** Holds the window in its place, and lets it go only for a tap on the status bar. */
export function watchStatusBar(): () => void {
  /** Until when a move is no tap. */
  let busy = 0;
  /**
   * The same, but the window may be put back before: after a step, after it was put back, and once it has another width.
   * It may just have got that, as this is loaded later than the page.
   */
  let settled = performance.now() + AFTER_WIDTH;
  let width = document.documentElement.clientWidth;
  let full = document.fullscreenElement;
  let isRising = false;
  let backAt = Number.NEGATIVE_INFINITY;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const back = (): void => {
    if (!isRising) return;
    clearTimeout(timer);
    isRising = false;
    backAt = performance.now();
    holdWindow();
    backOnceStill();
  };
  const settle = (ms: number): void => {
    settled = Math.max(settled, performance.now() + ms);
  };
  let still: ReturnType<typeof setTimeout> | undefined;
  const putBack = (): void => {
    if (Math.abs(windowPan()) > 0.5) settle(AFTER_PUT);
    holdWindow();
  };
  const backOnceStill = (): void => {
    clearTimeout(still);
    still = setTimeout(() => {
      if (isRising) return;
      if (performance.now() < busy) return backOnceStill();
      putBack();
      if (!document.documentElement.hasAttribute("data-keyboard")) seatWindow();
    }, AFTER_TOUCH);
  };
  /** Into full screen and out of it iOS moves an iPad's window too, and a `scroll` may come before the event of it. */
  const onFull = (): void => {
    if (document.fullscreenElement === full) return;
    full = document.fullscreenElement;
    settle(AFTER_WIDTH);
  };
  const onScroll = (): void => {
    onFull();
    // iOS takes no order while it scrolls: what is put back meanwhile flickers, and ends up in the wrong place.
    if (!isRising) {
      const pan = windowPan();
      const now = performance.now();
      const isMoved = now < busy || now < settled || document.documentElement.hasAttribute("data-keyboard");
      // A flick on the composer goes on moving the window long after the finger has left: until that is still, no tap.
      if (isMoved && Math.abs(pan) > 0.5) busy = Math.max(busy, now + AFTER_TOUCH);
      // In an app it is 1px, which nobody sees. Put back under the finger, iOS would leave the window at the top and say
      // that it is in its place: from then on it had nowhere to go for a tap.
      if (isMoved && pan !== 0 && Math.abs(pan) <= 1) return backOnceStill();
      if (isMoved && Math.abs(pan) > 0.5) backOnceStill();
      if (isMoved || pan >= -0.5) return putBack();
      isRising = true;
      if (performance.now() - backAt > AFTER_PUT) toTop();
    }
    clearTimeout(timer);
    timer = setTimeout(back, DONE);
  };
  // Not each: a tap on the status bar also brings back a toolbar that was away, and that is a `resize` too.
  const onResize = (): void => {
    const { clientWidth } = document.documentElement;
    if (clientWidth === width) return;
    width = clientWidth;
    settle(AFTER_WIDTH);
  };
  const onScrollEnd = (e: Event): void => {
    if (e.target === document) back();
  };
  const onTouch = (e: TouchEvent): void => {
    busy = e.touches.length > 0 ? Number.POSITIVE_INFINITY : performance.now() + AFTER_TOUCH;
    // Should it not have gone back before, no `scroll` tells of it, and a tap would do nothing from then on.
    if (e.touches.length === 0) backOnceStill();
  };
  const onFocus = (): void => {
    busy = Math.max(busy, performance.now() + AFTER_FOCUS);
  };
  const onStep = (): void => {
    settle(AFTER_STEP);
  };
  /** Back from another app. */
  const onShown = (): void => {
    if (document.hidden) return;
    settle(AFTER_WIDTH);
    backOnceStill();
  };
  // iOS takes no order while it scrolls: put back then, the page would be drawn somewhere else than it is.
  const onKey = (e: KeyboardEvent): void => {
    if (!e.defaultPrevented && scrollsWindow(e)) e.preventDefault();
  };
  const touches = ["touchstart", "touchend", "touchcancel"] as const;
  const focuses = ["focusin", "focusout"] as const;
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize);
  document.addEventListener("fullscreenchange", onFull);
  document.addEventListener("scrollend", onScrollEnd);
  window.addEventListener("keydown", onKey);
  window.addEventListener("popstate", onStep);
  document.addEventListener("visibilitychange", onShown);
  for (const name of touches) document.addEventListener(name, onTouch, { capture: true, passive: true });
  for (const name of focuses) document.addEventListener(name, onFocus);
  // As the app starts, the style that gives the document its px may come later than the window is put there.
  const started = setTimeout(backOnceStill, AFTER_WIDTH);
  return () => {
    clearTimeout(timer);
    clearTimeout(still);
    clearTimeout(started);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onResize);
    document.removeEventListener("fullscreenchange", onFull);
    document.removeEventListener("scrollend", onScrollEnd);
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("popstate", onStep);
    document.removeEventListener("visibilitychange", onShown);
    for (const name of touches) document.removeEventListener(name, onTouch, { capture: true });
    for (const name of focuses) document.removeEventListener(name, onFocus);
  };
}

/** On the view that runs under Safari's bars. */
const VIEW = "data-stack-still";
/** On `<html>` while something lies over the view, such as a sheet. */
const COVERED = "data-stack-covered";

/** Says on `<html>` whether the view is out of reach, as it is behind a dialog, by itself or with all of the app. */
function watchCovered(view: HTMLElement): () => void {
  let outer = view;
  while (outer.parentElement && outer.parentElement !== document.body) outer = outer.parentElement;
  const both = [view, outer];
  const say = (): void => {
    const isCovered = both.some((el) => el.hasAttribute("inert") || el.getAttribute("aria-hidden") === "true");
    document.documentElement.toggleAttribute(COVERED, isCovered);
  };
  const watch = new MutationObserver(say);
  for (const el of both) watch.observe(el, { attributeFilter: ["inert", "aria-hidden"] });
  say();
  return () => {
    watch.disconnect();
    document.documentElement.removeAttribute(COVERED);
  };
}

/** In a Safari tab, where the view runs under the bars and the window rests as far down as it does (bleed.ts). */
const IN_TAB =
  // No finger moves the window. With the keyboard up or a sheet over the view iOS does not either: it stays `hidden`.
  `html[${TAPS}] { touch-action: pinch-zoom; }` +
  `html[${TAPS}]:not([data-keyboard], [${COVERED}]) { overflow: visible !important; }` +
  // As iOS takes the window up, the view goes with it, and seems to stand still. The browser does it by itself: a
  // script would be a frame late. Not `position: sticky`, for which Safari fills the status bar with one colour.
  "@keyframes stack-still { from { transform: translateY(calc(-1 * var(--stack-bleed-top))); } to { transform: none; } }" +
  `[${VIEW}] { animation: stack-still linear both; animation-timeline: scroll(root); animation-range: 0px var(--stack-bleed-top); }`;
/**
 * Where no bar lies on the page: an app on the home screen, and Safari on an iPad, whose bars are all above the window.
 * The document is as high as the window there: 1px more over it is enough.
 */
const ABOVE =
  `html[${TAPS}] { min-height: calc(var(--stack-window, 100svh) + 1px) !important; touch-action: pinch-zoom; }` +
  `html[${TAPS}] body { padding-top: 1px !important; }`;

let holders = 0;
let release: () => void = () => {};

function start(isUnderBars: boolean): () => void {
  const style = document.createElement("style");
  style.textContent = isUnderBars ? IN_TAB : ABOVE;
  document.head.append(style);
  document.documentElement.setAttribute(TAPS, "");
  const stop = watchStatusBar();
  if (!isUnderBars) setRoomAbove(1);
  // Kept with an entry in the history while the window was at the top, its place would come back with the dialog or page
  // that Back closes, and look like a tap. In a Safari tab bleed.ts sees to it.
  const restoration = history.scrollRestoration;
  if (!isUnderBars) history.scrollRestoration = "manual";
  return () => {
    stop();
    if (!isUnderBars) history.scrollRestoration = restoration;
    document.documentElement.removeAttribute(TAPS);
    style.remove();
    if (!isUnderBars) setRoomAbove(0);
  };
}

/** From `listenForTaps`: a tap on the status bar brings to its top what is in front, for as long as the view is there. */
export function followTaps(view: HTMLElement, isUnderBars: boolean): () => void {
  if (!onIos(navigator as BrowserInfo)) return () => {}; // an app in the Dock of a Mac
  if (isUnderBars) view.setAttribute(VIEW, "");
  const stopCovered = isUnderBars ? watchCovered(view) : undefined;
  if (holders++ === 0) release = start(isUnderBars);
  return () => {
    stopCovered?.();
    view.removeAttribute(VIEW);
    if (--holders === 0) release();
  };
}
