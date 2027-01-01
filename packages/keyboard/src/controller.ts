/**
 * The soft keyboard, the way a native app sees it: a rectangle that takes the bottom of the screen,
 * and a page that ends above it.
 *
 * `installKeyboard()` reads the visual viewport and writes
 * CSS variables on the root element, so a layout needs no JavaScript to follow the keyboard:
 *
 * - `--keyboard-inset`         px the page gives up at the bottom, set once where the browser draws the
 *                              move (see `./glide`), else animated like the keyboard
 * - `--keyboard-safe-bottom`   the home-indicator inset, going to 0 as the keyboard covers it
 * - `html[data-keyboard]` while it is up, `="bar"` when it is only the bar iOS shows for a hardware one,
 *                              `="leaving"` on its way down where the page follows it frame by frame
 * - `html[data-keyboard-tight]`   while it leaves less than 200px of the page
 * - `html[data-keyboard-gliding]` (`="up"`, `="down"`) while the browser draws the move: the page is laid out down to the lower of its two ends,
 *                              and a bar slides over that, so what lies under the bar shows below it
 *
 * A page gives its root `height: calc(100dvh - var(--keyboard-inset, 0px))`, or names it as `fit`;
 * everything inside lays itself out with flex as it always did. (`StackView` and `SplitView` of
 * `@veynode/navigation` do it by themselves, with `avoidKeyboard`.) Sheets stand on the keyboard through the same variable, a bar at the foot of a page rides up because its page got
 * shorter, and a focused field in a scroll area is brought above the keyboard.
 *
 * All of that is for iOS. Other browsers are asked to make the room themselves
 * (`interactive-widget=resizes-content`): the layout is then already smaller, the lift is 0, and the
 * browser scrolls to the field. Only the state is published there.
 */
import { caretForTap, caretLine, scrollToCaret } from "./caret";
import type { Part, Places, Slide } from "./glide";
import {
  cubicBezier,
  type ElementKind,
  dragDismisses,
  IOS_KEYBOARD_MOTION,
  insetInSteps,
  insetUnderKeyboard,
  isTap,
  keyboardOverlap,
  type KeyboardDirection,
  type KeyboardMotion,
  measureKeyboard,
  nextRest,
  panFor,
  restsAtEnd,
  revealDelta,
  takesKeyboard,
  turnedRest,
  tween,
} from "./logic";
import { standInFor } from "./stand-in";
import { type BrowserInfo, getBleed, onIos, panWindow, restingAt, windowPan } from "./window";

export interface KeyboardState {
  /** The keyboard is up, or rising. */
  readonly up: boolean;
  /** Its size, in CSS px. */
  readonly height: number;
  /** What the page gives up at the bottom: `height`, or 0 when the browser already resized the layout. */
  readonly lift: number;
}

const DOWN: KeyboardState = { up: false, height: 0, lift: 0 };
let state: KeyboardState = DOWN;
const listeners = new Set<() => void>();

function publish(next: KeyboardState): void {
  if (next.up === state.up && next.height === state.height && next.lift === state.lift) return;
  state = next;
  for (const l of listeners) l();
}

/** Calls `listener` when the keyboard goes up, comes down or changes size. Returns the unsubscribe. */
export function subscribeKeyboard(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Where the keyboard is now. */
export function getKeyboardState(): KeyboardState {
  return state;
}

/** Less than any keyboard, more than the bar iOS shows at the bottom for a hardware one. */
const LEAST_KEYS = 120;
/** Less than any keyboard of an iPad that stands on the bottom of its screen. */
const LEAST_IPAD_KEYS = 200;
/** What that bar takes of the screen, with its gap, where iOS has not told or tells too much (measured on iOS 27). */
const BAR = 68;
/** No keyboard this long after a tap on a field: iOS tells of one after some 200 ms. */
const NO_KEYS_MS = 600;
/** Back from another app iOS has the keyboard in its place after 200 to 650 ms, if it brings it (measured on iOS 27). */
const BACK_MS = 900;
/** What a Safari tab leaves out then, for good: its small address is gone, and it does not count the bar over the keys. */
const UNTOLD = { least: 80, most: 120 };
/** So long after an iPad was turned iOS has let go of the window. */
const TURNED_MS = 900;
/** And so long after a field has lost the focus there. */
const LEFT_MS = 300;
/** As the person goes to another app the page is turned and turned back for a picture of it: that lasts not so long. */
const PICTURED_MS = 250;
/** Once the turned window is told of, or a field has the focus, so long until it has told of a hardware keyboard's bar. */
const TOLD_MS = 400;
/** And so long after a keyboard on the screen has made way for that bar. */
const TOLD_AFTER_KEYS_MS = 700;
/** Of a window smaller than the screen iOS tells the right height with a new focus, and so long after it. */
const FRESH_MS = 1000;
/** The first height of a keyboard may take so long after the person has gone to a field, on a busy computer. */
const COMES_MS = 3000;
/** Any other height there is asked for anew once iOS has told nothing else for so long. */
const DOUBTED_MS = 700;
/** With the focus handed over and back the answer is there after some 100 ms, for a keyboard on the screen. */
const HANDED_MS = 400;
/** And after 250 to 350 ms once no field had it: if not, there is no keyboard. */
const ANSWERED_MS = 700;
/** So often it asks, and again only so long after that: the answers may never settle. */
const MOST_ASKED = 3;
const ASKED_MS = 10_000;
/** So much of such a window stays in sight as long as the height is in doubt. */
const LEAST_SEEN = 120;
/** On the Home Screen it tells of the wrong height up to so long before the page hears of the turn. */
const TOLD_AHEAD_MS = 300;
/** Another layout has its field, with the focus, after so long. */
const ANEW_MS = 2000;
/**
 * What a keyboard comes for, and how long it may take on a slow phone. Rather too long: without one that is there Return
 * would send what is half written.
 */
const CALLS = ["pointerdown", "keydown", "focus", "visibilitychange"] as const;
const CALLED_MS = 10_000;
const FOCUS = ["blur", "focusout", "focus", "focusin"] as const;
const WORD = ["compositionstart", "compositionend"];

/**
 * The person types on the screen. With a hardware keyboard this is false, also while iOS shows its bar
 * for it. For what a key means: Return is a new line where there is no comfortable Shift+Return.
 */
export function typesOnScreen(): boolean {
  return state.up && state.height >= LEAST_KEYS;
}

/** Of a window of an iPad: the height is in doubt, and the last that was certain was that of the bar. */
let isBarInDoubt = false;

/**
 * As `typesOnScreen`, but with a hardware keyboard false too while the height in a window of an iPad is in doubt. For
 * whether a field may get the focus without raising a keyboard.
 */
export function hasScreenKeys(): boolean {
  return typesOnScreen() && !isBarInDoubt;
}

export interface KeyboardOptions {
  /** The element that gets the variables. Default `document.documentElement`. */
  readonly root?: HTMLElement | undefined;
  /** Override the motion of the page following the keyboard. Defaults to the platform's keyboard. */
  readonly motion?: Partial<Record<KeyboardDirection, KeyboardMotion>> | undefined;
  /** A drag down on the page lowers the keyboard (`scroll-dismisses-keyboard`). Default true. */
  readonly dismissOnDrag?: boolean | undefined;
  /** A tap on empty page lowers the keyboard. Default true. */
  readonly dismissOnTap?: boolean | undefined;
  /** Scroll the focused field above the keyboard. Default true. */
  readonly reveal?: boolean | undefined;
  /**
   * Who scrolls. `contained`: the page fits the window and scrolls inside its own areas (the
   * default for an app shell): the keyboard shrinks the page and the browser's own pan is undone.
   * `document`: the window itself scrolls (a long article, a plain form): the browser's pan and
   * scroll-into-view are left alone, only the variables are published. `auto` decides from whether
   * the document scrolls when the field is focused.
   */
  readonly scroll?: "contained" | "document" | "auto" | undefined;
  /** Keep scroll areas that rest at their end (a chat list) at their end as the page shrinks. Default true. */
  readonly stickToEnd?: boolean | undefined;
  /** A selector for the element that should shrink with the keyboard; adds the one CSS rule for it. */
  readonly fit?: string | undefined;
}

/** Elements that keep the keyboard up when tapped or dragged on. The controls below do so when tapped. */
export const KEEP_KEYBOARD_ATTRIBUTE = "data-keyboard-keep";

/** A sheet that a finger drags down and away. */
const SHEET = "[data-keyboard-sheet]";

/** On a box of `avoidKeyboard` while the keyboard is there for a sheet over it, until it is gone, also once the sheet is. */
const BEHIND_ATTRIBUTE = "data-keyboard-behind";

/** What scrolls the text of one field as if it was that field: of an editor. */
const TEXT = "[data-keyboard-text]";

/** An area that stays where it is, whichever field in it has the focus. It may come and go as the area is scrolled. */
const STAY = "[data-keyboard-stay]";

const INTERACTIVE = `input, textarea, select, button, a[href], label, summary, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="switch"], [${KEEP_KEYBOARD_ATTRIBUTE}]`;

function kindOf(el: Element | null): ElementKind | undefined {
  if (!(el instanceof HTMLElement)) return undefined;
  const field = el as Partial<HTMLInputElement>;
  return {
    tag: el.tagName,
    type: field.type,
    editable: el.isContentEditable,
    readOnly: field.readOnly,
    disabled: field.disabled,
    inputMode: el.inputMode,
  };
}

/** The element raises the soft keyboard while it has focus. */
export function isTextEntry(el: EventTarget | null): boolean {
  const kind = el instanceof Element ? kindOf(el) : undefined;
  return kind !== undefined && takesKeyboard(kind);
}

/** The frames that said that no field in them has the focus. */
const idle = new WeakSet<Element>();
/** The focus is in a frame. Whether a field there has it, only a keyboard that comes can tell, or the frame. */
const inFrame = (): boolean => document.activeElement instanceof HTMLIFrameElement && !idle.has(document.activeElement);
const lookers = new Set<() => void>();

/**
 * A field in the frame has got the focus, or lost it. The frame's page says so to this one, which cannot hear it and
 * would set off only once the keyboard has gone. One that says the one has to say the other.
 */
export function typingInFrame(frame: HTMLIFrameElement, typing: boolean): void {
  if (typing) idle.delete(frame);
  else idle.add(frame);
  for (const look of lookers) look();
}

/** The field that an iPad took the focus from as it was turned. For the page it still has it. */
let turnedFrom: HTMLElement | undefined;
/** What the person writes in: what has the focus, also while an iPad is turned and nothing may have it. */
export const writesIn = (): Element | null => turnedFrom ?? document.activeElement;

const installed = new WeakSet<HTMLElement>();
/** Where a field is shown to iOS while it takes focus: px below the top, clear of any keyboard. */
const HELD_AT = 80;
/** With the arrows over the keyboard iOS looks for the field only some frames after the focus: 65 to 130 ms (27.3 simulator). */
const ARROWS_MS = 200;
/** A focus this soon after a finger or a key is theirs. The arrows are not the page's, which hears of no press. */
const PRESSED_MS = 300;
/** After a key that only types the page moves the focus at once, as from digit to digit of a code. An arrow comes later. */
const TYPED_MS = 50;
/** The height a tall field is shown to iOS with, about that of a line of text. */
const LOW = 44;
/** A smooth scroll to a field is over after this long. */
const SETTLE_MS = 500;
/** The caret moved this recently: a scroll that nobody made by hand is the browser going after it. */
const CARET_MS = 1000;
/** Without another scroll event for this long, a scroll is over. */
const QUIET_MS = 150;
/** How much of the field shows, in twentieths: each one more or less is told. */
const PARTS = Array.from({ length: 21 }, (_, i) => i / 20);
/** The share of the layout a phone's keyboard takes, bar above it included, until one has been seen. */
const LIKELY_SHARE = 0.47;
/** What the last keyboard took of the layout. */
let lastLift = 0;
/** Kept for the next time the page is opened, by the width: on its side a phone has another keyboard. */
const liftKey = (): string => `veynode-keyboard ${window.innerWidth}`;
const keptLift = (): number => {
  try {
    return Number(localStorage.getItem(liftKey())) || 0;
  } catch {
    return 0; // no storage: it is a guess again
  }
};
const keepLift = (): void => {
  try {
    localStorage.setItem(liftKey(), String(lastLift));
  } catch {}
};
/** The middle of what the keyboard leaves of a layout this high. */
const middleOf = (height: number): number => (height - (lastLift || height * LIKELY_SHARE)) / 2;

/**
 * Where iOS wants the middle of a field that takes focus, in px below the top of the window: one that stands
 * there it does not pan to. For the page in a frame, which has to hold its fields there itself, as `hold` does
 * for those of this page. Undefined where nothing pans.
 */
export function fieldMiddle(): number | undefined {
  return onIos(navigator) ? middleOf(document.documentElement.clientHeight) : undefined;
}

/**
 * How long the frame takes that lays the page out for a move the browser draws, longer than any after it.
 * The move sets off that much later, or the first of it to be seen would be a jump.
 */
const SETUP_MS = 24;
/** The same on the way down where the page is laid out anew in each frame. */
const SETUP_DOWN_MS = 80;
/**
 * On the way down iOS draws nothing for a moment once the field has lost the focus, 50 to 120 ms. A move that set off
 * meanwhile would leap, so it stands at its start until iOS draws again (`setOff`), and this long if it never says so.
 */
const HELD_UP_MS = 1000;
/**
 * An iPhone's keyboard goes so long after its field has lost the focus. Read off a recording of a real one. On its way
 * up it sets off as iOS tells of it: a page that waited was behind it, hidden for a moment (tried on a real iPhone).
 */
const GOES_AFTER_MS = 40;
/** So far on its way down it is before iOS draws the page again. */
const SEEN_AFTER_MS = 30;
/** No keyboard takes longer to come after the focus. One that has not come by then was for none: the page goes back. */
const LATEST_KEYS_MS = 500;
/** An area that has scrolled this shortly before glides: a finger on it stops that, and is no tap. */
const GLIDES_MS = 150;
/** A finger that is down for longer wants the caret's glass or a menu, not a tap. */
const TAP_MS = 400;
/** The page is on its way for a keyboard, and iOS has told of none by then: it goes back. */
const NONE_CAME_MS = 200;
/** One frame, in which the browser hears that it may set off. With a finger that scrolls as well it takes two. */
const FRAME_MS = 16;
/** iOS raises the keyboard for a field that gets the focus this soon after a tap, not for one that gets it later. */
const GESTURE_MS = 1000;
/** A finger that rests this long before it moves is after the text under it, not the keyboard. */
const HELD_MS = 500;
/** How far from the caret a finger still takes hold of it. */
const CARET_REACH = 24;
/** Less than this left above the keyboard, and the page has to give up more than room: a phone on its side. */
const TIGHT = 200;
/** Air between a field and the edges of what shows. */
const GAP = 16;

/**
 * Asks the browser to shrink the page for the keyboard, in the page's viewport tag. Not for iOS, which
 * shrinks it and pans the window as well. A page that says there what it wants keeps it.
 */
function askToResize(): () => void {
  const tag = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!tag || tag.content.includes("interactive-widget")) return () => {};
  const before = tag.content;
  tag.content = `${before}, interactive-widget=resizes-content`;
  return () => {
    tag.content = before;
  };
}

const reducedMotion = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The focused element, looking through shadow roots. */
function activeElement(): Element | null {
  let at = document.activeElement;
  while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
  return at;
}

/** A sticky box at the edge it sticks to: scrolling its area does not move it. */
function isStuck(el: HTMLElement, style: CSSStyleDeclaration, area: HTMLElement): boolean {
  const box = el.getBoundingClientRect();
  const around = area.getBoundingClientRect();
  return (
    Math.abs(box.top - around.top - parseFloat(style.top)) <= 1 ||
    Math.abs(around.bottom - box.bottom - parseFloat(style.bottom)) <= 1
  );
}

/** Every scroll area that moves the element, innermost first, across shadow boundaries. */
export function scrollersOf(el: HTMLElement): HTMLElement[] {
  const found: HTMLElement[] = [];
  let sticky: { el: HTMLElement; style: CSSStyleDeclaration } | undefined;
  let at: Node | null = el;
  while (at && at !== document.body && at !== document.documentElement) {
    if (at instanceof ShadowRoot) {
      at = at.host;
      continue;
    }
    if (at instanceof HTMLElement) {
      const style = getComputedStyle(at);
      const scrolls = style.overflowY === "auto" || style.overflowY === "scroll";
      if (at !== el && scrolls) {
        const held = sticky && isStuck(sticky.el, sticky.style, at);
        if (!held && at.scrollHeight > at.clientHeight) found.push(at);
        sticky = undefined; // it sticks to the nearest area only
      }
      if (style.position === "fixed") break;
      if (style.position === "sticky") sticky = { el: at, style };
    }
    at = at.parentNode;
  }
  return found;
}

/** How far an area can still scroll towards its end. A reversed column counts back from 0 at the end. */
function roomBelow(area: HTMLElement): number {
  if (getComputedStyle(area).flexDirection === "column-reverse") return Math.max(0, -area.scrollTop);
  return Math.max(0, area.scrollHeight - area.clientHeight - area.scrollTop);
}

/** How far it can scroll towards its start. */
const roomAbove = (area: HTMLElement): number => Math.max(0, area.scrollHeight - area.clientHeight - roomBelow(area));

/**
 * How much of what an area shows between `top` and `bottom` lies under bars pinned inside it (a sticky
 * title bar, a sticky row of buttons). A bar the field itself is in covers nothing.
 */
function pinnedOver(
  area: HTMLElement,
  field: HTMLElement,
  top: number,
  bottom: number,
): { top: number; bottom: number } {
  const root = area.getRootNode() as Document | ShadowRoot;
  const box = area.getBoundingClientRect();
  const barAt = (y: number): DOMRect | undefined => {
    for (const hit of root.elementsFromPoint?.(box.left + box.width / 2, y) ?? [])
      for (let el: Element | null = hit; el && el !== area && area.contains(el); el = el.parentElement)
        if (getComputedStyle(el).position === "sticky" && !el.contains(field)) return el.getBoundingClientRect();
    return undefined;
  };
  const above = barAt(top + 1);
  const below = barAt(bottom - 1);
  // One that fills the area is not a bar.
  const share = (px: number): number => (px > 0 && px < (bottom - top) / 2 ? px : 0);
  return { top: share(above ? above.bottom - top : 0), bottom: share(below ? bottom - below.top : 0) };
}

/** Written on an element passed to `avoidKeyboard`: px of it that the keyboard covers now. */
const OVERLAP = "--keyboard-overlap";
const LIFT = "--keyboard-inset";
const SAFE_BOTTOM = "--keyboard-safe-bottom";
interface Avoider {
  /** What has the variables for all that is in it, so that it needs none of the root's. */
  readonly own: () => HTMLElement | undefined;
  /** The room it makes now. */
  readonly given: () => number;
  readonly give: (px: number, isAtRest: boolean) => void;
  /**
   * `--keyboard-inset` and `--keyboard-safe-bottom` for everything inside; undefined takes them away. `all`: also for what
   * is not in front.
   */
  readonly inside: (vars: { readonly lift: number; readonly inset: number } | undefined, all?: boolean) => void;
}
const avoiding = new Map<HTMLElement, Avoider>();
const roomMakers = new Set<() => void>();

/**
 * Keeps an element's content clear of the keyboard, like UIKit's keyboard layout guide: while the
 * keyboard is up the element carries `--keyboard-overlap`, the part of it that is covered,
 * animated with the keyboard. Pad or shorten its content by that much:
 *
 *   padding-bottom: var(--keyboard-overlap, 0px);   box-sizing: border-box;
 *
 * With `apply` the number goes to that function and no variable is written. Prefer it around a large
 * page: a variable is inherited, so each frame of it restyles everything inside the element. For the
 * same reason `--keyboard-inset` and `--keyboard-safe-bottom` then change in a step or three inside the
 * element (`insetInSteps`); outside (sheets, bars fixed to the window) they move by the frame.
 *
 * `front` is the part of the element that is seen, of several that lie over each other. As long as the page moves only
 * that one gets the variables, and `apply` is called once more when it has come to rest, for what the others need.
 *
 * The element's own box must not depend on the number. Returns a function that stops it.
 * `StackView` and `SplitView` do this themselves.
 */
export function avoidKeyboard(
  element: HTMLElement,
  apply?: (px: number, isAtRest: boolean) => void,
  front: () => HTMLElement | null = () => element,
): () => void {
  let given = 0;
  /** It was told on the way, and has to hear that the page is at rest. */
  let isOwed = false;
  let held: { readonly by: HTMLElement; readonly vars: string } | undefined;
  /** The part that was in front as the keyboard came. Once another is, both are seen as they change over. */
  let cameTo: HTMLElement | undefined;
  const avoider: Avoider = {
    own: () => (apply ? (front() ?? element) : undefined),
    given: () => given,
    give(px, isAtRest) {
      const changed = px !== given || (isAtRest && isOwed);
      given = px;
      if (apply) {
        if (!changed) return;
        isOwed = !isAtRest;
        apply(px, isAtRest);
        // An explicit 0 while the keyboard is up: the variable inherits, and an ancestor's is not this box's.
      } else if (px <= 0 && !state.up) element.style.removeProperty(OVERLAP);
      else element.style.setProperty(OVERLAP, `${px}px`);
    },
    inside(vars, all = false) {
      if (!apply) return;
      const now = front() ?? element;
      if (!vars) cameTo = undefined;
      else if (!all) cameTo ??= now;
      const by = all || (cameTo && cameTo !== now) ? element : now;
      const next = vars && `${vars.lift} ${vars.inset}`;
      if (held?.vars === next && (!held || held.by === by)) return;
      if (held && (!vars || held.by !== by)) {
        held.by.style.removeProperty(LIFT);
        held.by.style.removeProperty(SAFE_BOTTOM);
      }
      held = next === undefined ? undefined : { by, vars: next };
      if (!vars) return;
      by.style.setProperty(LIFT, `${vars.lift}px`);
      by.style.setProperty(SAFE_BOTTOM, `${vars.inset}px`);
    },
  };
  avoiding.set(element, avoider);
  for (const run of roomMakers) run();
  return () => {
    avoiding.delete(element);
    avoider.inside(undefined);
    avoider.give(0, true);
    element.style.removeProperty(OVERLAP);
  };
}

/**
 * Marks a scroll area that should stay at its end, if it is there, as the keyboard comes and goes
 * (`PageScroll` has it). `="end"` is for one that lives at its end, a chat: it also goes there when
 * everything fitted before the keyboard took its room, where any other area shows its start. An area
 * with `flex-direction: column-reverse` holds its end by itself and needs none of this.
 */
export const END_ANCHOR_ATTRIBUTE = "data-keyboard-scroll";

let glide: typeof import("./glide") | undefined;
/** Gets what has the browser draw the move. Until it is here, or if it cannot be had, the page moves by the frame. */
export const loadGlide = async (): Promise<void> => {
  glide ??= await import("./glide").catch(() => undefined);
};

export function installKeyboard(options: KeyboardOptions = {}): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};
  const root = options.root ?? document.documentElement;
  const viewport = window.visualViewport;
  if (!viewport || installed.has(root)) return () => {};
  installed.add(root);

  const ios = onIos(navigator);
  if (ios) void loadGlide();
  const undoResize = ios ? undefined : askToResize();
  lastLift = ios ? keptLift() : 0;
  const motions: Record<KeyboardDirection, KeyboardMotion> = { ...IOS_KEYBOARD_MOTION, ...options.motion };

  const isIpad = ios && !/iPhone/.test(navigator.userAgent);

  // A probe in the layout viewport. `100dvh` is the layout's height: `innerHeight` follows the
  // visual viewport down on iOS. Its padding reads the device's bottom inset, which `env()` hides
  // from us as soon as we override `--keyboard-safe-bottom`.
  const probe = document.createElement("div");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText =
    "position:fixed;left:0;top:0;width:0;height:100dvh;box-sizing:border-box;padding-bottom:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none";
  document.body.append(probe);
  /**
   * While iOS has the window off its place with the keyboard up, `100dvh` is some px short on the home screen (measured:
   * 867 for 874). Taken for a lower keyboard, the page would be laid out for that and move the window itself, iOS be off
   * again by that, and so on: all of the page trembled. So it is as high as it was.
   */
  const layoutHeight = (): number => {
    const { height } = probe.getBoundingClientRect();
    const isOff = ios && to > 0 && viewport.offsetTop > 1.5; // 1: where it rests there
    return isOff && rest.width === window.innerWidth ? Math.max(height, rest.height) : height;
  };
  const insetNow = (): number => parseFloat(getComputedStyle(probe).paddingBottom) || 0;

  /** Not from `scale`: the page zoom of Safari's menu is in it as well, also at rest. */
  const pinched = (): boolean => Math.abs(document.documentElement.clientWidth / viewport.width - 1) > 0.01;
  /** With the page made smaller iOS zooms in on fields whose words are large enough otherwise. */
  let zoom = 1;
  const noteZoom = (): void => {
    if (!ios || pinched() || zoom === viewport.scale) return;
    zoom = viewport.scale;
    if (zoom < 0.99) root.style.setProperty("--keyboard-page-zoom", zoom.toFixed(3));
    else root.style.removeProperty("--keyboard-page-zoom");
  };

  let rest = { width: window.innerWidth, height: probe.getBoundingClientRect().height };
  let restInset = insetNow();

  // ---- the animated lift ---------------------------------------------------------------------
  let shown = 0; // what is written now
  let from = 0;
  let to = 0;
  let peak = 0;
  let startedAt = 0;
  let motion: KeyboardMotion = motions.rise;
  let raf = 0;

  // Scroll areas resting at their end when a move begins stay there while it runs. An area that has
  // never scrolled is at its start, so the ones that have are all there is to look through; the
  // attribute adds those that were at their end before this was listening.
  const scrolled = new Set<HTMLElement>();
  const onScroll = (e: Event): void => {
    if (!(e.target instanceof HTMLElement) || isTextEntry(e.target) || scrolled.has(e.target)) return;
    // Those that left the page go here too: where no keyboard ever comes, `pin` never runs.
    for (const el of scrolled) if (!el.isConnected) scrolled.delete(el);
    scrolled.add(e.target);
  };
  if (options.stickToEnd !== false) document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  let pinned: HTMLElement[] = [];
  const pin = (isGoing = false): void => {
    pinned = [];
    if (options.stickToEnd === false || documentMode) return;
    for (const el of scrolled) if (!el.isConnected) scrolled.delete(el);
    const areas = new Set([...scrolled, ...document.querySelectorAll<HTMLElement>(`[${END_ANCHOR_ATTRIBUTE}]`)]);
    // The one under a finger goes where the finger takes it: the drag may be what put the keyboard away.
    // On the way up it rises with the rest, and would fall back where it has landed.
    const dragged = isGoing ? touch?.target : undefined;
    // A form at its end is not a chat: its last rows may stay behind, the field being typed in may not.
    const typing = field();
    const moving = new Set(typing ? scrollersOf(typing) : []);
    pinned = [...areas].filter(
      (el) =>
        !el.closest("[inert]") &&
        !(dragged instanceof Node && el.contains(dragged)) &&
        !moving.has(el) &&
        (restsAtEnd(el) || (el.getAttribute(END_ANCHOR_ATTRIBUTE) === "end" && el.scrollHeight <= el.clientHeight)),
    );
  };

  // Boxes behind a sheet when the keyboard came for a field in it (out of reach: `inert`, or `aria-hidden`
  // as most dialog libraries have it). They stay as they are, as in a native
  // app, until it is gone: joining in as the sheet closes would throw them up and let them down again.
  const behind = new Set<HTMLElement>();
  const setBehind = (el: HTMLElement, is: boolean): void => {
    if (is) behind.add(el);
    else behind.delete(el);
    el.toggleAttribute(BEHIND_ATTRIBUTE, is);
  };
  /** Who is behind a sheet is settled as a move begins: one that landed has slid along until now. */
  let isLanding = false;
  const stays = (el: HTMLElement): boolean => {
    if (
      !flight &&
      !isLanding &&
      !behind.has(el) &&
      avoiding.get(el)?.given() === 0 &&
      el.closest('[inert], [aria-hidden="true"]')
    )
      setBehind(el, true);
    if (behind.has(el) && el.contains(activeElement()) && field()) setBehind(el, false);
    return behind.has(el);
  };

  /** What does not change while the page is looked at for a move. To read it again would lay the page out once more. */
  let looking: { readonly height: number; readonly bottoms: ReadonlyMap<HTMLElement, number> } | undefined;
  const lookAt = (height: number): void => {
    const up = windowPan();
    const outer = [...avoiding.keys()].filter((el) => ![...avoiding.keys()].some((of) => of !== el && of.contains(el)));
    looking = { height, bottoms: new Map(outer.map((el) => [el, el.getBoundingClientRect().bottom + up])) };
  };

  /** The size of the window that room was made in last. */
  let roomIn = "";
  const sizeNow = (): string => `${window.innerWidth} ${Math.round(layoutHeight())}`;
  const makeRoom = (isAtRest = false): void => {
    if (isIpad) roomIn = sizeNow();
    if (shown <= 0) {
      if (to <= 0) for (const el of behind) setBehind(el, false);
      for (const [el, { give, inside }] of avoiding) {
        give(0, isAtRest);
        // On its way up it is laid out without the keyboard, for a look, and keeps its own values meanwhile: were
        // they the root's, all that is in it would be restyled each time those change.
        // On its way down it keeps them too, until the root has the same again.
        const isFree = to <= 0 && !root.style.getPropertyValue(LIFT);
        const isBehind = to > 0 && stays(el);
        if (isFree) inside(undefined);
        else inside(to <= 0 || isBehind ? { lift: 0, inset: restInset } : { lift: to, inset: 0 }, isBehind);
      }
      return;
    }
    // Outermost first: once an ancestor has made room, the boxes inside it may have none left to make.
    const boxes = [...avoiding]
      .filter(([el, { inside }]) => {
        if (!stays(el)) return true;
        inside({ lift: 0, inset: restInset }, true);
        return false;
      })
      .sort(([a], [b]) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    // Not before those behind a sheet have an inset of their own: laid out with the sheet's, which is 0 above the
    // keyboard, a list in one of them gets shorter for that moment, and is no longer at its end.
    const height = boxes.length > 0 ? (looking?.height ?? layoutHeight()) : 0;
    const inset = insetInSteps(restInset, to > 0 ? 1 : shown / peak);
    for (const [el, { give, inside }] of boxes) {
      inside({ lift: to, inset });
      // iOS pans the page for a moment before the pan is undone; the box has not moved because of it.
      const bottom = looking?.bottoms.get(el) ?? el.getBoundingClientRect().bottom + windowPan();
      const overlap = keyboardOverlap({ bottom, layoutHeight: height, lift: shown });
      give(Math.round(overlap * 100) / 100, isAtRest);
    }
  };
  const makeRoomNow = (): void => makeRoom(!raf && !flight);
  /** The lift may be the same in a window of another size, and the room for it is not. */
  const makeRoomAnew = (): void => {
    if (to <= 0 || raf || flight) return;
    makeRoom(true);
    pan();
  };
  roomMakers.add(makeRoomNow);

  // How far the window is panned to show a field the page made no room for (`panFor`). It follows the
  // keyboard up, and goes back with it: by then the field may have lost the focus it is measured by.
  let panned = 0;
  let pannedFrom = 0;
  const pan = (): void => {
    if (documentMode) return;
    if (shown <= 0) panned = 0;
    else if (to <= 0) panned = Math.round((pannedFrom * shown) / from);
    else if (options.reveal !== false) {
      const el = field();
      if (!el || release) return; // while it is held near the top its place says nothing
      const box = partToShow(el, layoutHeight() - shown);
      const scrollable = scrollersOf(el).reduce((sum, a) => sum + roomBelow(a), 0);
      const up = windowPan();
      panned = panFor({
        top: box.top + up,
        bottom: box.bottom + up,
        layoutHeight: layoutHeight(),
        lift: shown,
        scrollable,
      });
    }
    holdPan();
  };
  const holdPan = (): void => {
    if (pinched()) return; // the window is the person's to move
    panWindow(panned, panned === 0 && viewport.offsetTop > 0);
  };

  /** The page is on its way already and still laid out as it was: whatever styles all of it anew waits a frame. */
  let isLate = false;
  /** It is on its way, or laid out for a look at that, and iOS has not told of the keyboard yet. */
  let isEarly = false;
  let tight = false;
  /** Only the bar for a hardware keyboard: also as it goes, when the state has no height any more. */
  let isBar = false;
  /** Says that the keyboard is there, also where the browser makes the room and nothing is lifted. */
  const mark = (): void => {
    if (isLate) return;
    const isUp = state.up || isEarly;
    const there = isUp || shown > 0;
    const how = isBar ? "bar" : isUp ? "" : "leaving";
    if (!there) delete root.dataset["keyboard"];
    else if (root.dataset["keyboard"] !== how) root.dataset["keyboard"] = how;
    root.toggleAttribute("data-keyboard-tight", there && tight);
  };

  /**
   * The field is in a box with variables of its own. Those of the root are for what stands outside of it, a sheet or a
   * dialog, and each time one changes, whichever it is, all of the document is styled anew: some 15 ms, where the
   * layout takes one. So they wait until the page has come to rest.
   */
  let isInside = false;
  const noteInside = (el: HTMLElement | undefined): void => {
    isInside = el !== undefined && [...avoiding.values()].some(({ own }) => own()?.contains(el));
  };
  const write = (value: number, isAtRest = false): void => {
    shown = value;
    const isForRoot = isAtRest || !isInside;
    if (value <= 0 && to <= 0) {
      if (isForRoot) {
        root.style.removeProperty(LIFT);
        root.style.removeProperty(SAFE_BOTTOM);
      }
      mark();
      makeRoom(isAtRest);
      for (const el of pinned) el.scrollTop = el.scrollHeight;
      if (panned > 0) pan();
      return;
    }
    if (isForRoot) {
      root.style.setProperty(LIFT, `${Math.round(value * 100) / 100}px`);
      root.style.setProperty(
        SAFE_BOTTOM,
        `${Math.round(insetUnderKeyboard(restInset, peak > 0 ? value / peak : 1) * 100) / 100}px`,
      );
    }
    mark();
    makeRoom(isAtRest);
    for (const el of pinned) el.scrollTop = el.scrollHeight;
    ride();
    pan();
  };

  const step = (now: number): void => {
    raf = 0;
    const t = tween(from, to, now - startedAt, motion);
    write(t.value, t.done);
    if (!t.done) raf = requestAnimationFrame(step);
    else if (to > 0) arrive();
  };
  const arrive = (): void => {
    const el = field();
    if (el) scrollToCaret(el, atStart);
    if (!leftAlone) reveal(false); // unless it was scrolled away by hand meanwhile
    pan();
    watch();
  };

  const moveTo = (next: number): void => {
    if (next === to) return;
    if (next <= 0) isEarly = false;
    if (to === 0) leftAlone = false;
    // The keyboard does not wait for the look. One that only gets higher waits no second time.
    const now = performance.now();
    const goesAt = flight && to > 0 ? Math.max(startedAt, now) : now;
    const el = next > 0 ? field() : undefined;
    if (el && !hasLookedAt(el, next)) lookAhead(el, next);
    pin(next < to);
    riding = [];
    from = flight ? tween(from, to, performance.now() - startedAt, motion).value : shown;
    pannedFrom = panned;
    to = next;
    // As it goes the field may have no focus any more.
    const typing = field();
    if (typing || next > 0) noteInside(typing);
    // Once the keyboard has covered the bottom inset, one that grows covers it still.
    if (next > 0) peak = from > 0 && from >= peak ? Math.min(peak, next) : next;
    motion = next > from ? motions.rise : motions.fall;
    startedAt = performance.now() - (motion.lead ?? 0);
    cancelAnimationFrame(raf);
    raf = 0;
    watch();
    const still = reducedMotion() || motion.duration <= 0;
    if (still || !fly(goesAt)) {
      drop();
      keepLayers([]);
      if (still) {
        write(next, true);
        if (next > 0) arrive();
      } else {
        raf = requestAnimationFrame(step);
        if (next > 0) reveal(true);
      }
    }
    movedAt = performance.now();
    if (ios && (next > 0 || !touch)) refuse(next > 0);
  };

  // ---- the same move, drawn by the browser ------------------------------------------------------
  // The page is laid out for the lower keyboard of the two while it moves: that one shows all that is
  // seen on the way. Going up it is laid out anew at the end, going down it is at once.
  interface Flight {
    readonly parts: readonly Animation[];
    /** Where areas are to be scrolled to once it has landed, and where they were as it began. */
    readonly areas: ReadonlyMap<HTMLElement, { readonly before: number; readonly after: number }>;
    /** Shows the caret again. iOS draws it where the field is laid out, not where it is on its way. */
    readonly showCaret: () => void;
  }
  let flight: Flight | undefined;
  /** When a field lost the focus last: the keyboard begins to go then. */
  let lostAt = Number.NEGATIVE_INFINITY;
  let lost: HTMLElement | undefined;
  /** Lets a move down that stands at its start go, with the next frame that iOS draws. */
  const setOff = (): void => {
    const waiting = flight;
    if (!waiting || to > 0) return;
    requestAnimationFrame(() => {
      if (flight !== waiting) return;
      // With a finger that scrolls as well it takes a frame more.
      startedAt = lostAt + GOES_AFTER_MS + (touch ? 1.5 : 0.5) * FRAME_MS;
      // Moved on, and not begun now: Safari would draw a new one from its place in the layout at first.
      // And by `currentTime`: a new `startTime` it does not hand on to what draws it.
      const at = HELD_UP_MS + performance.now() - startedAt;
      for (const part of waiting.parts) part.currentTime = at;
    });
  };
  /**
   * What moved with the keyboard goes back with it: it keeps its layer meanwhile, or the first frames of
   * the way back are spent on making one. By `opacity`, which unlike `transform` leaves a `fixed` box inside alone.
   */
  let layers = new Map<Part, string>();
  const keepLayers = (els: readonly Part[]): void => {
    for (const [el, before] of layers) if (!els.includes(el)) el.style.willChange = before;
    layers = new Map(els.map((el) => [el, layers.get(el) ?? el.style.willChange]));
    for (const el of els) el.style.willChange = "opacity";
  };
  const drop = (): void => {
    for (const part of flight?.parts ?? []) part.cancel();
    flight?.showCaret();
    flight = undefined;
    isLate = false;
    root.removeAttribute("data-keyboard-gliding");
  };
  const land = (): void => {
    isLate = false;
    const areas = flight?.areas ?? new Map();
    const scrolledBy = new Map([...areas].map(([area, at]) => [area, area.scrollTop - at.before]));
    // Each look at the page after a write lays it out: so what does not change is read before, and all is written at once.
    looking = { height: layoutHeight(), bottoms: new Map() };
    drop();
    isLanding = true;
    write(to, true);
    isLanding = false;
    looking = undefined;
    for (const [area, at] of areas) {
      if (pinned.includes(area)) continue;
      area.scrollTop = at.after + (scrolledBy.get(area) ?? 0);
      ours.set(area, area.scrollTop);
    }
    if (to <= 0) {
      keepLayers([]);
      return;
    }
    arrive();
  };
  /**
   * The look at the way up, taken as a finger comes down on a field: it lays the whole page out, twice, which takes
   * longer than the keyboard waits. It is for the keyboard there was last, and for a page that has not changed since.
   * `seen`: where all stands before.
   */
  let ahead:
    | {
        readonly el: HTMLElement;
        readonly to: number;
        readonly seen: Places;
        readonly slides: readonly Slide[];
        readonly areas: Map<HTMLElement, { readonly before: number; readonly after: number }>;
      }
    | undefined;
  /** The field the look ahead is for: it has no focus yet. */
  let expected: HTMLElement | undefined;
  const lookAhead = (el: HTMLElement, lift = lastLift): void => {
    ahead = undefined;
    if (!ios || !glide || to !== 0 || shown !== 0 || flight || raf || hadBar || leaving || lift < LEAST_KEYS) return;
    if (!el.isConnected || reducedMotion() || pinched() || typeof root.animate !== "function") return;
    refreshMode();
    if (documentMode) return;
    const { placesAgain, placesIn, showsThrough, slidesBetween, wayInOf } = glide;
    if (wayInOf(el).animations.length > 0) return; // it is measured where it ends, once it goes there
    expected = el;
    noteInside(el);
    pin();
    from = pannedFrom = 0;
    to = peak = lift;
    const height = layoutHeight();
    const was = { tight, isEarly };
    tight = height - to < TIGHT;
    isEarly = true;
    const seen = placesIn(document.body, height - to - 1, height, []);
    const areas = new Map(scrollersOf(el).map((area) => [area, { before: area.scrollTop, after: 0 }]));
    lookAt(height);
    write(to);
    reveal(false);
    const end = placesAgain(seen, []);
    for (const [area, at] of areas) areas.set(area, { ...at, after: area.scrollTop });
    const moved = panned > 0;
    looking = undefined;
    // Before a frame is drawn all is as it was. From there it slides too: the page is laid out anew once it has landed.
    ({ tight, isEarly } = was);
    to = 0;
    // iOS may have told of the keyboard already, and `mark` would write these again: a layout more.
    delete root.dataset["keyboard"];
    root.toggleAttribute("data-keyboard-tight", false);
    isLate = true;
    write(0, true);
    isLate = false;
    for (const [area, { before }] of areas) {
      area.scrollTop = before;
      ours.set(area, area.scrollTop);
    }
    pinned = [];
    expected = undefined;
    const slides = slidesBetween(seen, seen, end, height);
    if (!moved && !showsThrough(slides, seen, seen, end, end)) ahead = { el, to: lift, seen, slides, areas };
  };
  /** When the keyboard is to set off, for a move that begins before it. */
  let dueAt: number | undefined;
  /** Has them set off with a keyboard that does so at `at`. */
  const rise = (slide: typeof import("./glide").slide, slides: readonly Slide[], at: number): Animation[] => {
    const { duration, curve } = motion;
    const now = performance.now();
    startedAt = at;
    const parts = slide(slides, { duration, easing: `cubic-bezier(${curve.join()})`, wait: at - now });
    // By itself it begins with the next frame, whenever that is.
    for (const part of parts) part.startTime = now;
    return parts;
  };
  /** Is there a look for this move, of the page as it is now? */
  const hasLookedAt = (el: HTMLElement, lift: number): boolean => {
    if (!ahead || !glide || ahead.el !== el || ahead.to !== lift) return false;
    for (const [area, { before }] of ahead.areas) if (area.scrollTop !== before) return false;
    for (const [part, now] of glide.placesAgain(ahead.seen, [])) {
      const then = ahead.seen.get(part);
      if (!then || !part.isConnected) return false;
      const by = now.glided - then.glided;
      // iOS may have the window a pixel off. Another line in the field is more.
      if (Math.abs(now.top - by - then.top) > 2 || Math.abs(now.bottom - by - then.bottom) > 2) return false;
    }
    return true;
  };
  /** Sets off by the look that was taken ahead. `false`: there is none for this move. */
  const flyAhead = (setOffAt: number): boolean => {
    const known = ahead;
    ahead = undefined;
    if (!known || !glide || from !== 0 || to !== known.to || flight || field() !== known.el) return false;
    const { isBusy, slide, wayInOf } = glide;
    if (wayInOf(known.el).animations.length > 0 || isBusy(known.slides, [])) return false;
    // The page stays as it is laid out until all have arrived: to do it now takes as long as the keyboard waits.
    for (const box of avoiding.keys()) stays(box); // as it is now, not once a dialog has opened on the way
    isLate = true;
    board(known.el, known.slides, rise(slide, known.slides, setOffAt), known.areas);
    return true;
  };
  const board = (
    typing: HTMLElement | undefined,
    slides: readonly Slide[],
    parts: readonly Animation[],
    areas: Flight["areas"],
  ): void => {
    const caret = typing?.style.caretColor ?? "";
    if (typing) typing.style.caretColor = "transparent";
    const showCaret = (): void => {
      if (typing) typing.style.caretColor = caret;
    };
    const now: Flight = { parts, areas, showCaret };
    flight = now;
    const tell = (): void =>
      void (flight === now && root.setAttribute("data-keyboard-gliding", to > 0 ? "up" : "down"));
    // All is styled anew for it: once the first picture is out.
    if (isLate) requestAnimationFrame(() => requestAnimationFrame(tell));
    else tell();
    keepLayers(slides.map(({ el }) => el));
    // Also if something else has cancelled one: it has to land all the same.
    void Promise.allSettled(now.parts.map((part) => part.finished)).then(() => flight === now && land());
  };
  /** Starts the move to `to`, with a keyboard that sets off at `goesAt`. `false`: not one for this, and the page is laid out as it is seen. */
  const fly = (goesAt: number): boolean => {
    // What moves in a frame is not ours to slide: the frame gets shorter with the keyboard, and its page follows.
    if (!ios || !glide || documentMode || forFrame || pannedFrom > 0) return false;
    if (typeof root.animate !== "function") return false;
    const setOffAt = dueAt ?? goesAt;
    if (flyAhead(setOffAt)) return true;
    const { isBusy, placesAgain, placesIn, showsThrough, join, slide, slidesBetween, wayInOf } = glide;
    const height = layoutHeight();
    const typing = field();
    // A sheet that has just opened goes the rest of its way in with the keyboard, as one move. Of two at once iOS draws
    // each from another moment after the stop for the focus, and the sheet leaps back and forth.
    const wayIn = typing && to > from ? wayInOf(typing) : undefined;
    const but = wayIn?.animations ?? [];
    // Laid out for a keyboard that is up, a box ends that much higher than it can.
    const line = height - Math.max(shown, from, to, flight ? peak : 0) - shown - 1;
    const seen = placesIn(document.body, line, height, [...but, ...(flight?.parts ?? [])], to > 0 ? undefined : lost);
    drop();
    wayIn?.skip();
    const areas = new Map(
      (typing ? scrollersOf(typing) : []).map((area) => [area, { before: area.scrollTop, after: 0 }]),
    );
    const low = Math.min(shown, to);
    const hidden = [...behind]; // laid out without the keyboard, for a look, it would be forgotten
    // Each look lays the whole page out, some 25 ms in which the keyboard goes on alone: one at the end, one at the start.
    lookAt(height);
    let end: Places | undefined;
    let moved = false;
    if (to > low) {
      write(to);
      reveal(false);
      end = placesAgain(seen, but);
      for (const [area, at] of areas) areas.set(area, { ...at, after: area.scrollTop });
      moved = panned > 0;
    }
    write(low);
    for (const [area, at] of end ? areas : []) {
      area.scrollTop = at.before;
      ours.set(area, area.scrollTop);
    }
    looking = undefined;
    if (moved) {
      wayIn?.goOn();
      write(from);
      return false;
    }
    // Laid out right after the field lost the focus, iOS at times scrolls the window to the end of a page that runs
    // under its bars. Measured there, the whole page would leap down by that much and glide back.
    holdPan();
    const laid = placesAgain(seen, but);
    if (!end) {
      end = laid;
      // Laid out for its end already: what they scroll from here on is by hand.
      for (const area of areas.keys()) areas.set(area, { before: area.scrollTop, after: area.scrollTop });
    }
    const slides = slidesBetween(seen, laid, end, height - from);
    const drawable = !isBusy(slides, but) && !showsThrough(slides, seen, laid, end, to > low ? end : seen);
    // Whoever draws it, it sets off from here: the look at the page took its time, and would be a jump at the start.
    const { duration, curve, lead = 0 } = motion;
    const wait = (to > 0 ? SETUP_MS : SETUP_DOWN_MS) - lead;
    startedAt = dueAt ?? performance.now() + wait;
    if (!drawable) {
      wayIn?.goOn();
      for (const el of hidden) setBehind(el, true);
      write(from); // a frame may be drawn before the first step
      return false;
    }
    for (const animation of but) animation.finish();
    const now = performance.now();
    let parts: readonly Animation[];
    if (to > 0) parts = rise(slide, slides, setOffAt);
    else if (leaving) {
      // The person's own way down is held until the field is let go of.
      startedAt = now + HELD_UP_MS;
      parts = slide(slides, { duration, easing: `cubic-bezier(${curve.join()})`, wait: HELD_UP_MS });
    } else {
      // After iOS took the focus itself the keyboard is on its way, and the page joins it where that is by now.
      const isLost = now - lostAt < NONE_CAME_MS;
      startedAt = isLost ? lostAt + GOES_AFTER_MS : now;
      parts = join(slides, {
        duration,
        progress: cubicBezier(curve),
        startedAt,
        seenAfter: isLost ? SEEN_AFTER_MS : 0,
      });
    }
    board(typing, slides, parts, areas);
    return true;
  };

  // ---- the focused field ---------------------------------------------------------------------
  const field = (): HTMLElement | undefined => {
    const active = activeElement();
    return expected ?? (active instanceof HTMLElement && isTextEntry(active) ? active : undefined);
  };

  // Does the window scroll, or does the page fit it and scroll inside? Read while no keyboard is up.
  const pageScrolls = (): boolean => {
    if (getBleed().bottom > 0) return false; // taller than the window, but held still in it
    const doc = document.scrollingElement ?? document.documentElement;
    // On an iPhone's home screen the window can be higher than what `clientHeight` says.
    return doc.scrollHeight > Math.max(doc.clientHeight, layoutHeight()) + 1 + restingAt();
  };
  let documentMode = options.scroll === "document" || (options.scroll !== "contained" && pageScrolls());
  // The one CSS rule that makes a page shrink with the keyboard, for an app that names its root.
  const fitStyle = options.fit ? document.createElement("style") : undefined;
  if (fitStyle) {
    fitStyle.textContent = `${options.fit} { height: calc(100dvh - var(--keyboard-inset, 0px)); }`;
    document.head.append(fitStyle);
  }
  const refreshMode = (): void => {
    if (options.scroll === undefined || options.scroll === "auto") documentMode = pageScrolls();
  };

  /**
   * The field with its label if there is room for both, else the field, else the line being typed. The box of both
   * comes first also because it stands still: a field that glides to a new place in it is seen where it was.
   */
  const partToShow = (el: HTMLElement, room: number): { top: number; bottom: number } => {
    const mine = el.getBoundingClientRect();
    const both = el.closest("[data-keyboard-field]")?.getBoundingClientRect() ?? mine;
    if (both.bottom - both.top < room) return both;
    if (mine.bottom - mine.top < room) return mine;
    return caretLine(el, atStart) ?? mine;
  };

  /**
   * How far an area has to scroll to show the field once the keyboard takes `lift`. `coming`: how far
   * areas inside it are already on their way to move the field up.
   */
  const hiddenBy = (scroller: HTMLElement, el: HTMLElement, lift: number, coming = 0): number => {
    const box = scroller.getBoundingClientRect();
    const height = layoutHeight();
    const style = getComputedStyle(scroller);
    const padTop = parseFloat(style.scrollPaddingTop) || 0;
    const padBottom = parseFloat(style.scrollPaddingBottom) || 0;
    // Only what is in the window can be read: a page may run past it, under the browser's bars.
    const top = Math.max(box.top, 0);
    const pinned = pinnedOver(scroller, el, top, Math.min(box.bottom, height - shown));
    const areaTop = Math.max(box.top + padTop, top + pinned.top);
    // The area ends higher once the page has given up the lift: judge by where it will end. One that
    // the keyboard does not reach keeps its place.
    const shrink = box.bottom > height - lift ? Math.max(0, lift - shown) : 0;
    const areaBottom = Math.min(box.bottom - shrink - padBottom, height - lift) - pinned.bottom;
    const room = areaBottom - areaTop - 2 * GAP;
    const part = partToShow(el, room);
    // What goes with the field and stands under it, such as a line of settings, if there is room for that too.
    const around = el.closest("[data-keyboard-field]");
    const under = around ? parseFloat(getComputedStyle(around).scrollMarginBottom) || 0 : 0;
    const bottom = part.bottom + (part.bottom - part.top + under < room ? under : 0);
    return revealDelta({ top: part.top - coming, bottom: bottom - coming, areaTop, areaBottom, gap: GAP });
  };

  const gliding = new Set<HTMLElement>();
  /** Where this last put each area, to tell its own scrolls from others'. */
  const ours = new WeakMap<HTMLElement, number>();
  function reveal(smooth: boolean): void {
    if (options.reveal === false || documentMode || flight) return;
    const el = field();
    if (!el || el.closest(STAY)) return;
    // A scroll still under way was for where things stood before; it would carry this field along.
    for (const area of gliding) {
      const at = area.scrollTop;
      area.scrollTop = at;
    }
    gliding.clear();
    const glide = smooth && !reducedMotion();
    let coming = 0;
    let later = false;
    // Inner area first; what each one does moves the field for the next.
    for (const scroller of scrollersOf(el)) {
      const delta = hiddenBy(scroller, el, to, coming);
      if (delta === 0) continue;
      // Near its end an area has no room to scroll until the page has shrunk; the ones around it wait for it.
      later ||= smooth && shown < to && delta > roomBelow(scroller);
      if (later) {
        riding.push(scroller);
        continue;
      }
      if (glide) {
        coming += Math.max(-roomAbove(scroller), Math.min(roomBelow(scroller), delta));
        gliding.add(scroller);
      }
      scroller.scrollBy({ top: delta, behavior: glide ? "smooth" : "instant" });
      ours.set(scroller, scroller.scrollTop);
    }
  }

  // Areas that gain the room to show the field only as the page shrinks: there it goes up on the keyboard's edge.
  let riding: HTMLElement[] = [];
  function ride(): void {
    const el = field();
    if (!el) return;
    for (const scroller of riding) {
      const delta = hiddenBy(scroller, el, shown);
      if (delta > 0) scroller.scrollBy({ top: delta, behavior: "instant" });
    }
  }

  // ---- keeping it in view --------------------------------------------------------------------
  // Typing is not all that takes the caret out of view: the space bar held down moves it, a selection is
  // dragged, a message appears above the field, a picture loads.
  let movedAt = Number.NEGATIVE_INFINITY;
  let caretAt = Number.NEGATIVE_INFINITY;
  let settle: ReturnType<typeof setTimeout> | undefined;
  /** The person has scrolled away from the field: it stays where they left it until they come back to it. */
  let leftAlone = false;
  /** The caret moved under a finger: the page must not, before the finger is up. */
  let owed = false;
  /** Of a selection, the end being moved is the first one. */
  let atStart = false;
  const keepInView = (): void => {
    if (to <= 0 || raf || flight || release || leftAlone) return; // `step` shows it again when the keyboard is up
    if (touch) {
      owed = true;
      return;
    }
    clearTimeout(settle);
    // A scroll to the field is still under way: it is not to be cut short, only to be checked after.
    const wait = movedAt + SETTLE_MS - performance.now();
    if (wait > 0) {
      settle = setTimeout(keepInView, wait);
      return;
    }
    reveal(false);
    pan();
  };

  /**
   * Something scrolled what the field is in. iOS does so by itself after a caret moved to the edge, further
   * than it has to and without a word: once it is done the caret is brought back. Any other scroll is the
   * person's (a finger, a trackpad, VoiceOver) or the app's, and is let be.
   */
  let chasing = false;
  let glided: { readonly area: EventTarget | null; readonly at: number } | undefined;
  const onAreaScroll = (e: Event): void => {
    glided = { area: e.target, at: performance.now() };
    const el = field();
    const area = e.target;
    if (flight && to > 0 && touch && el && area instanceof HTMLElement && area !== el && area.contains(el))
      if (ours.get(area) !== area.scrollTop) leftAlone = true;
    if (
      !el ||
      to <= 0 ||
      raf ||
      flight ||
      release ||
      !(area instanceof HTMLElement) ||
      area === el ||
      !area.contains(el)
    )
      return;
    if (ours.get(area) === area.scrollTop) return;
    const now = performance.now();
    if (touch) leftAlone = true;
    else if (now < movedAt + SETTLE_MS) keepInView();
    else if (chasing || now < caretAt + CARET_MS) {
      chasing = true;
      clearTimeout(settle);
      settle = setTimeout(() => {
        chasing = false;
        keepInView();
      }, QUIET_MS);
    } else leftAlone = true;
  };

  let ends: { el: HTMLElement; start: number; end: number } | undefined;
  const onSelection = (): void => {
    const el = field();
    if (!el || to <= 0 || asking) return;
    if (touch) touch.text = true;
    caretAt = performance.now();
    if (el instanceof HTMLTextAreaElement) {
      const next = { el, start: el.selectionStart, end: el.selectionEnd };
      if (ends?.el === el && ends.start === next.start && ends.end === next.end) return;
      atStart = ends?.el === el && ends.end === next.end && ends.start !== next.start;
      ends = next;
    }
    leftAlone = false;
    keepInView();
  };

  // Tells when less of the field shows than before, whatever the reason. The keyboard is not part of
  // what the browser takes for hidden, so it is cut off by hand.
  let seen: IntersectionObserver | undefined;
  const watch = (): void => {
    seen?.disconnect();
    seen = undefined;
    const el = field();
    if (!el || to <= 0 || documentMode || options.reveal === false || typeof IntersectionObserver === "undefined")
      return;
    seen = new IntersectionObserver(keepInView, { rootMargin: `0px 0px ${-Math.round(to)}px 0px`, threshold: PARTS });
    seen.observe(el);
  };

  // ---- reading the viewport ------------------------------------------------------------------
  /** The field that has the focus and no keyboard: it kept it as the keyboard left, or got it from code. */
  let left: HTMLElement | undefined;
  /** The keyboard came for a field in a frame. */
  let forFrame = false;
  /**
   * With a hardware keyboard iOS shows its bar for a field that gets the focus, and tells the page nothing: the
   * viewport stays as high as it was (measured on an iPhone; it does tell when the bar takes a keyboard's place).
   * So the bar is taken to be there when a tap on a field brings no keyboard, or a key is pressed without one.
   */
  let untold = false;
  /**
   * Once an iPhone Duo has been folded or unfolded, iOS tells of a viewport of no height, or of far less than none, for
   * as long as there is no keyboard (measured on iOS 27.3). That is none of a keyboard either: on its way the composer
   * went off the top of the screen, and then down to its place. An iPad's window that is picked up is told of less than
   * none as well, and that counts (see `look`).
   */
  const heightTold = (): number => (viewport.height <= 0 && !isIpad ? layoutHeight() : viewport.height);
  /** The last to come was the bar: at the next tap it is expected at once. */
  let hadBar = false;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  /** The field that has a bar iOS would not tell of. */
  const barField = (): HTMLElement | undefined => {
    // In a browser the bar lies on the browser's own at the bottom, and hides nothing of the page.
    if (!/iPhone/.test(navigator.userAgent) || !(navigator as BrowserInfo).standalone || documentMode) return undefined;
    const el = field();
    return el?.inputMode === "none" ? undefined : el;
  };
  const expectBar = (after: number): void => {
    clearTimeout(waiting);
    const el = barField();
    if (!el) return;
    const expect = (): void => {
      if (state.up || leaving || field() !== el) return;
      untold = hadBar = true;
      queue();
    };
    if (after > 0) waiting = setTimeout(expect, after);
    else expect();
  };
  /**
   * The person went to another app with the keyboard up. As they come back iOS first tells of none, and brings it a
   * moment later. The page stays as it was until then: gone down, its field would have iOS pan the window to it.
   */
  let away = false;
  let returning: ReturnType<typeof setTimeout> | undefined;
  /** How far the page was lifted as they went, for as long as the field keeps its keyboard. */
  let before = 0;
  const stay = (): void => {
    clearTimeout(returning);
    away = false;
    before = 0;
  };
  const onVisibility = (): void => {
    clearTimeout(returning);
    if (document.visibilityState === "hidden") {
      turned = undefined;
      if (turns > 0) clearTimeout(turning);
      turns = 0;
      if (!ios || !state.up || to <= 0) return;
      away = true;
      before = to;
    } else if (away) {
      // As the keyboard comes iOS looks for the field, and pans to it.
      const el = field();
      if (el && !documentMode) hold(el, BACK_MS);
      returning = setTimeout(() => {
        away = false;
        // The field may have only the bar now, also where it had a keyboard before, and iOS does not tell of that.
        if (barField()) untold = true;
        // Laid out for that picture, the room was that of the page on its other side.
        if (isIpad) makeRoomAnew();
        queue();
      }, BACK_MS);
    }
  };
  /** The keyboard with what a tab leaves out of it once the person is back. */
  const whole = (told: ReturnType<typeof measureKeyboard>): ReturnType<typeof measureKeyboard> => {
    if (!told || before === 0 || (navigator as BrowserInfo).standalone || !/iPhone/.test(navigator.userAgent))
      return told;
    const less = before - told.lift;
    return less >= UNTOLD.least && less <= UNTOLD.most && told.height >= LEAST_KEYS
      ? { ...told, height: told.height + less, lift: before }
      : told;
  };
  /** A keyboard on the screen of an iPad was there for this field. */
  let hadKeys = false;
  /** A window smaller than the screen: a keyboard may cover little of it. */
  const isSmaller = (): boolean =>
    [window.screen.width, window.screen.height].every((side) => Math.abs(side - window.outerHeight) > 40);
  /** How much of the window is seen, in px of the screen, as iOS tells it. */
  let shows = 0;
  /**
   * What iOS tells of such a window, and how much of that counts. As it is moved, made larger or gets another keyboard
   * iOS may take its place on the screen off twice, tell of a moment in between, or nothing (measured on iPadOS 27.3).
   * Which of these it was cannot be known, so no height is trusted but the one after a new focus: until then the room
   * only has to be enough, and then the field gets the focus anew.
   */
  let inWindow: { readonly told: number; readonly counts: number; readonly firstAt?: number | undefined } | undefined;
  /** The last height that was certain was one of a keyboard on the screen. It outlives the moment in which nothing is told. */
  let hadScreenKeys: boolean | undefined;
  /** What was seen over a keyboard on the screen the last time it was certain: the same height is no news. */
  let known: number | undefined;
  let freshUntil = Number.NEGATIVE_INFINITY;
  /** The field was given the focus anew, and iOS has not answered yet. */
  let asking = false;
  /** Since then it has told of no keyboard: the next height is the answer, also if it is the same. */
  let isGone = false;
  let asked = 0;
  let askedAt = 0;
  let doubting: ReturnType<typeof setTimeout> | undefined;
  /** Each time iOS tells, also while the person is away: of two heights after none the first is right. */
  const look = (isEditing: boolean, isOther: boolean): void => {
    const scale = viewport.scale || 1;
    shows = viewport.height * scale;
    if (!isIpad) return;
    if (!isEditing || pinched() || !isSmaller()) {
      if (asking && isEditing) return;
      forgetWindow();
      if (!isSmaller()) hadScreenKeys = undefined;
      return;
    }
    const now = performance.now();
    if (isOther) {
      asked = 0;
      known = undefined;
    }
    const whole = layoutHeight() * scale;
    if (whole - shows < BAR / 2) {
      // Picked up, or the keyboard was put away: the field is not to bring it back.
      if (asking) isGone = true;
      else if (inWindow) forgetWindow();
      return;
    }
    if (inWindow && !isOther && !(asking && isGone) && Math.abs(inWindow.told - shows) <= 2) return;
    // Of a moment in between, or of a bar: then the field is asked once more.
    const covered = whole - shows;
    if (asking && (shows <= 0 || (covered > BAR + 2 && covered < LEAST_KEYS))) return;
    const isKnown = known !== undefined && Math.abs(known - shows) <= 2;
    if (asking || (now < freshUntil && shows > 0) || (isKnown && !inWindow)) {
      asking = isBarInDoubt = false;
      freshUntil = Number.NEGATIVE_INFINITY;
      clearTimeout(doubting);
      inWindow = { told: shows, counts: shows, firstAt: isKnown || away ? now : undefined };
      hadScreenKeys = covered >= LEAST_KEYS;
      if (hadScreenKeys) known = shows;
      return;
    }
    const { counts, firstAt } = inWindow ?? { counts: shows, firstAt: now };
    const isSecond =
      inWindow !== undefined &&
      firstAt !== undefined &&
      !isOther &&
      now < firstAt + FRESH_MS &&
      shows < counts &&
      whole - counts >= LEAST_KEYS;
    inWindow = { told: shows, counts: isSecond ? counts : Math.max(shows, LEAST_SEEN), firstAt };
    hadScreenKeys ??= typesOnScreen();
    isBarInDoubt = !hadScreenKeys;
    doubt(hadScreenKeys && (firstAt !== undefined || isOther));
  };
  const forgetWindow = (): void => {
    clearTimeout(doubting);
    inWindow = undefined;
    freshUntil = Number.NEGATIVE_INFINITY;
    asking = isBarInDoubt = false;
    asked = 0;
  };
  /** A field nobody sees, which has the focus for a moment. */
  let other: HTMLTextAreaElement | undefined;
  if (isIpad) {
    other = document.createElement("textarea");
    other.tabIndex = -1;
    other.setAttribute("aria-hidden", "true");
    other.style.cssText = `position:fixed;left:0;top:${HELD_AT}px;width:1px;height:1px;font-size:16px;opacity:0;pointer-events:none`;
    document.body.append(other);
  }
  /**
   * Gives the field the focus anew, which the page does not hear of. `isHanded`: from another field, as then a keyboard
   * on the screen stays where it is. Of the bar for a hardware one iOS tells nothing then, or another wrong height: it
   * needs a moment in which no field has the focus.
   */
  const doubt = (isHanded: boolean): void => {
    clearTimeout(doubting);
    if (performance.now() > askedAt + ASKED_MS) asked = 0;
    if (asked >= MOST_ASKED) return;
    doubting = setTimeout(() => {
      const el = activeElement();
      if (!(el instanceof HTMLElement) || !isTextEntry(el) || documentMode) return;
      if (away || leaving || composes || touch || performance.now() - pressedAt < DOUBTED_MS) {
        doubt(isHanded);
        return;
      }
      asked++;
      askedAt = performance.now();
      ask(el, isHanded);
    }, DOUBTED_MS);
  };
  const ask = (el: HTMLElement, isHanded: boolean): void => {
    asking = true;
    isGone = false;
    const selection = el.isContentEditable ? document.getSelection() : null;
    const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0).cloneRange() : undefined;
    const goBack = (): void => {
      if (el.isConnected) unheard(() => el.focus({ preventScroll: true }));
      if (activeElement() !== el) {
        other?.blur();
        asking = false;
        queue();
        return;
      }
      if (range) {
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
      freshUntil = performance.now() + FRESH_MS;
      doubting = setTimeout(() => unanswered(el, isHanded), isHanded ? HANDED_MS : ANSWERED_MS);
    };
    if (isHanded && other) {
      const to = other;
      to.inputMode = el.inputMode;
      unheard(() => to.focus({ preventScroll: true }));
      goBack(); // some ms later the keyboard would be on its way down
    } else {
      unheard(() => el.blur());
      // At once iOS takes no notice, and later the keyboard is gone.
      doubting = setTimeout(() => {
        if (document.activeElement === document.body) goBack();
        else {
          asking = false;
          queue();
        }
      });
    }
  };
  const unanswered = (el: HTMLElement, isHanded: boolean): void => {
    const covered = (layoutHeight() - viewport.height) * (viewport.scale || 1);
    if (isHanded && activeElement() === el && (covered < BAR / 2 || covered > BAR + 2)) {
      ask(el, false);
      return;
    }
    asking = isBarInDoubt = false;
    hadScreenKeys = covered >= LEAST_KEYS;
    if (covered < BAR / 2) untold = true;
    else if (inWindow) {
      inWindow = { told: shows, counts: shows };
      if (covered >= LEAST_KEYS) known = shows;
    }
    queue();
  };
  /**
   * When a keyboard on the screen makes way for the bar of a hardware one, an iPad tells of the bar or of nothing, and
   * half a second later of 40 to 81 px more than the bar takes, by the language. It never takes that back (measured on
   * iPadOS 27.3).
   */
  const ofBar = (told: ReturnType<typeof measureKeyboard>): ReturnType<typeof measureKeyboard> => {
    if (!isIpad) return told;
    // Safari's menu makes the px of the page larger or smaller, and not the bar.
    const scale = viewport.scale || 1;
    if (inWindow) {
      const less = Math.round((inWindow.counts - shows) / scale);
      if (told && told.height - less >= LEAST_KEYS) hadKeys = true;
      return told && { ...told, height: told.height - less, lift: Math.max(0, told.lift - less) };
    }
    const bar = Math.round(BAR / scale);
    const isHigh = told !== null && told.height * scale >= (turned ? LEAST_KEYS : LEAST_IPAD_KEYS);
    const isOfBar = turned !== undefined && isWrong(turned, isHigh);
    if (!told) return told;
    if (turned && (!isHigh || isOfBar)) return { ...told, height: bar, lift: told.lift > 0 ? bar : 0 };
    if (isHigh) hadKeys = true;
    else if (hadKeys) {
      const height = Math.min(told.height, bar);
      return { ...told, height, lift: Math.max(0, told.lift - (told.height - height)) };
    }
    return told;
  };
  /**
   * An iPad was turned, or its window got another size, while the person wrote with a hardware keyboard: since then iOS
   * tells too much of its bar.
   */
  type Turned = {
    readonly field: Element | null;
    readonly at: number;
    /** Until then what it tells is of the bar. Undefined: it has not told of the turned window yet. */
    until?: number | undefined;
    /** How high it said that the window was over the bar. It tells the same again with each new focus. */
    readonly wrong: number[];
    /** The field that has a keyboard on the screen, and since when it has it no more. */
    keys?: { readonly field: Element | null; gone?: number } | undefined;
    /** Since when it tells of the bar as it is, with the focus where it was. */
    rightAt?: number | undefined;
  };
  let turned: Turned | undefined;
  /** When a keyboard on the screen was told of last where none had been. */
  let keysAt = Number.NEGATIVE_INFINITY;
  const noteBar = (): void => {
    const now = performance.now();
    // Of a window smaller than the screen `look` knows.
    const isKeys = isSmaller() || (typesOnScreen() && now - keysAt > TOLD_AHEAD_MS);
    turned = isKeys ? undefined : { field: activeElement(), at: now, wrong: [] };
  };
  /** Whether so much is told of the bar. In doubt it is a keyboard: too much room is better than a hidden field. */
  const isWrong = (since: Turned, isHigh: boolean): boolean => {
    const now = performance.now();
    const { keys, wrong } = since;
    // Safari turns the page half a second before it tells how high the window is.
    if (Math.abs(viewport.width - document.documentElement.clientWidth) <= 2) since.until ??= now + TOLD_MS;
    if (!isHigh) {
      if (keys) keys.gone ??= now;
      since.rightAt ??= now;
      return false;
    }
    const known = wrong.findIndex((one) => Math.abs(one - shows) <= 2);
    // It tells the wrong height with a new focus, or soon after. Later that is a keyboard which came as the iPad was turned.
    if (known >= 0) {
      if (since.rightAt === undefined || now < since.rightAt + TOLD_AFTER_KEYS_MS) {
        since.rightAt = undefined;
        return true;
      }
      wrong.splice(known, 1);
    }
    const field = activeElement();
    const isAfterKeys =
      keys?.gone !== undefined &&
      keys.field === field &&
      now < keys.gone + TOLD_AFTER_KEYS_MS &&
      // Tapped again, the field gets its keyboard back.
      tappedAt < keys.gone;
    if (since.until === undefined || now < since.until || isAfterKeys) {
      wrong.push(Math.round(shows));
      since.rightAt = undefined;
      return true;
    }
    since.keys = { field };
    return false;
  };
  /**
   * After a turn an iPad tells a wrong height of the keyboard some 400 ms later, and never takes it back. That is over
   * once the field has lost the focus (measured on iPadOS 27.3).
   *
   * The page does not hear of it: a name that is half written would be kept, and an address be gone. It is told once
   * the person really leaves the field.
   *
   * With a hardware keyboard the person goes on in the same field, and what iOS tells of the bar is wrong with a new
   * focus as well, up to half of the screen: that height counts as the bar's until they leave the app.
   */
  const onTurn = (): void => {
    const active = activeElement();
    if (!(active instanceof HTMLElement) || (field() === undefined && !inFrame())) return;
    noteBar();
    queue();
    if (isSmaller()) return;
    clearTimeout(turning);
    turns++;
    turning = setTimeout(() => {
      const isTurned = turns % 2 === 1;
      turns = 0;
      if (isTurned && !turned && active === activeElement()) {
        turnedFrom = active;
        unheard(() => active.blur());
      }
      turning = setTimeout(settleTurned, TURNED_MS - PICTURED_MS);
    }, PICTURED_MS);
  };
  const settleTurned = (): void => {
    if (turnedFrom && !turnedFrom.isConnected) turnedFrom = undefined;
    const now = activeElement();
    if ((now !== document.body && now !== turned?.field) || documentMode || pinched()) return;
    // iOS keeps the window where it was panned to for the field.
    panned = 0;
    panWindow(0, true);
    // With Safari's bars over the page all that is `fixed` may stand too high, until the field has lost the focus once.
    if (!(now instanceof HTMLElement) || !isTextEntry(now) || viewport.offsetTop < 1) return;
    unheard(() => now.blur());
    turning = setTimeout(() => {
      if (activeElement() === document.body && now.isConnected) unheard(() => now.focus({ preventScroll: true }));
    }, LEFT_MS);
  };
  /** A word is being put together, which would go with the focus. */
  let composes = false;
  const noteWord = (e: Event): void => void (composes = e.type === "compositionstart");
  let isUnheard = false;
  const unheard = (change: () => void): void => {
    isUnheard = true;
    change();
    isUnheard = false;
  };
  const hush = (e: FocusEvent): void => {
    if (!isUnheard) return;
    e.stopImmediatePropagation();
    if (asking ? e.type === "focusin" && e.target !== other : e.type === "focusin" || e.type === "focusout") onFocus(e);
  };
  const leaveTurned = (e: Event): void => {
    const el = turnedFrom;
    if (!el || (e.type === "pointerdown" && e.target !== el && keeps(e.target))) return;
    turnedFrom = undefined;
    if (e.target === el || !el.isConnected) return;
    el.dispatchEvent(new FocusEvent("blur"));
    el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  };
  let turning: ReturnType<typeof setTimeout> | undefined;
  /** How often within `PICTURED_MS`. */
  let turns = 0;
  /** The size of an iPad's window, which a keyboard leaves as it is. */
  let outer = `${window.outerWidth} ${window.outerHeight}`;
  let isResized = false;
  /** Of the last look: how high the screen was. */
  let screenHeight = window.screen?.height ?? 0;
  let screenWidth = window.screen?.width ?? 0;
  /**
   * When something last happened that brings a keyboard: a tap, a focus, or the way back to the app. One that has come
   * and gone was the answer to it.
   */
  let calledAt = Number.NEGATIVE_INFINITY;
  const onCall = (): void => {
    calledAt = performance.now();
  };
  const sync = (): void => {
    frame = 0;
    // A move that starts now is measured from where the field really is. One a copy stands in for waits for iOS.
    if (!(standing && standing === field())) release?.();
    if (leaving) return;
    const typing = field() !== undefined;
    const editing = typing || inFrame();
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.closest("[inert]")) active.blur();
    const { width } = rest;
    const now = { width: window.innerWidth, height: layoutHeight() };
    const wasTurned = now.width !== width && window.screen.height !== screenHeight;
    // The divider of a split screen, and not a keyboard: nothing has asked for one.
    const isLowered = !ios && typing && !state.up && performance.now() - calledAt > CALLED_MS;
    // Beside another app the window gets only a part of what the screen has more.
    const wasWhole = Math.abs(width - screenWidth) <= 2;
    rest =
      wasTurned && wasWhole && !ios && typing && to + state.height > 0
        ? turnedRest({ ...rest, screen: screenHeight }, { ...now, screen: window.screen.height })
        : nextRest(rest, now, (typing || to > 0) && !isLowered);
    screenHeight = window.screen.height;
    screenWidth = window.screen.width;
    // Chrome looks for the field as the keyboard comes, and not again.
    if (wasTurned && !ios && typing) requestAnimationFrame(() => field()?.scrollIntoView({ block: "nearest" }));
    const outerNow = `${window.outerWidth} ${window.outerHeight}`;
    isResized ||= outerNow !== outer;
    look(editing || asking, outerNow !== outer);
    // On the Home Screen a turn is heard of only after iOS has told the wrong height.
    if (isIpad && editing && (rest.width !== width || outerNow !== outer)) noteBar();
    outer = outerNow;
    // Off its place the window is some px short (`layoutHeight`).
    if (isIpad && isResized && viewport.offsetTop <= 1.5) rest = now;
    if (viewport.offsetTop <= 1.5) isResized = false;
    if (ios && rest.width !== width) {
      // Turned: the keyboard has another height there.
      lastLift = keptLift();
      ahead = undefined;
      before = 0;
    }
    if (!typing && to === 0) restInset = insetNow();
    noteZoom();
    const measured = measureKeyboard({
      editing,
      pinched: pinched(),
      layoutHeight: layoutHeight(),
      restHeight: rest.height,
      visual: { height: heightTold(), offsetTop: viewport.offsetTop },
    });
    if (away && !editing) stay(); // no field, so no keyboard comes back
    // The field gets the focus anew.
    if (asking) return;
    if (away) {
      // What iOS says until then comes and goes, also how high the window is.
      if (measured) {
        holdPan();
        queue(); // it may not let go of the window at once, and tells nothing when it does
      }
      return;
    }
    if (!measured || !typing) before = 0;
    if (!typing) hadKeys = false;
    const told = ofBar(whole(measured));
    if (told || !typing) untold = false;
    if (told) hadBar = told.height < LEAST_KEYS;
    const frameNow = told ?? (untold && !pinched() ? { height: BAR, lift: BAR } : null);
    if (frameNow) {
      confirm(); // first: what the others do as they hear of it would hold the page up
      tight = layoutHeight() - frameNow.lift < TIGHT;
      isBar = frameNow.height < LEAST_KEYS;
      forFrame = !typing;
      if (frameNow.lift > 0 && frameNow.lift !== lastLift) {
        lastLift = frameNow.lift;
        if (ios && !isBar) keepLift();
      }
      // iOS pans the page to the field; the layout makes room, so undo the pan, down to what the
      // field still needs. A page that scrolls the window itself keeps the browser's own pan.
      if (!documentMode) holdPan();
      if (!typesOnScreen() && !isBar) keysAt = performance.now();
      publish({ up: true, height: frameNow.height, lift: frameNow.lift });
      moveTo(documentMode ? 0 : frameNow.lift);
      if (isIpad && roomIn !== sizeNow()) makeRoomAnew();
    } else if (!editing) {
      publish(DOWN);
      moveTo(0);
    } else if (state.up && pinched()) {
      // With the keyboard up: the viewport says nothing about the keyboard now. Keep what we have.
    } else if (state.up) {
      // Android's back button, the iPad's hide-keyboard key, a keyboard pinched to float, or a hardware one connected: they look
      // the same, the viewport is back in one step and the field keeps the focus. It must: with the last
      // two the person is still typing.
      publish(DOWN);
      moveTo(0);
      calledAt = Number.NEGATIVE_INFINITY;
      if (ios) left = field();
    }
    // editing, but no frame yet: the keyboard is on its way; keep what we have.
    mark();
  };

  let frame = 0;
  const queue = (): void => {
    if (!frame) frame = requestAnimationFrame(sync);
  };
  const syncNow = (): void => {
    // For a person who is coming back iOS has not looked for the field yet. Under the bars of a tab it need not wait:
    // held for longer, the window goes after its caret once it is let go of.
    if (!away || getBleed().bottom > 0) release?.();
    cancelAnimationFrame(frame);
    sync();
  };
  lookers.add(syncNow);

  /**
   * iOS decides while a field takes focus how far it will pan the page to it, from where the field
   * stands at that moment. The page is about to make room itself, so a pan on top of that carries the
   * field up and drops it again. For the length of the focus event the field is therefore shown near
   * the top, where nothing has to move for it, and is back in place before a frame is drawn.
   *
   * What iOS really wants is the field in the middle of what the keyboard leaves. Near the top it cannot
   * have that, a window at its start does not scroll up. One that runs under the bars has room above, so
   * there the field is shown in that middle. The keyboard's size is a guess the first time; being off by
   * some px moves the window by half of that, for the moment until `holdPan`. A window that iOS has moved
   * up takes the `position: fixed` boxes along, and they stay there until the keyboard is gone.
   *
   * The arrows over the keyboard tell of nothing but the focus, and iOS looks at the field later: it is held
   * for that long (`time`), with a copy in its place (`standInFor`). So it is for a person back from another app.
   */
  let release: (() => void) | undefined;
  /** The field that a copy stands in for. */
  let standing: HTMLElement | undefined;
  const hold = (el: HTMLElement, time = ARROWS_MS): boolean => {
    release?.();
    const box = el.getBoundingClientRect();
    const middle = getBleed().bottom > 0;
    const at = middle ? middleOf(layoutHeight()) - box.height / 2 : HELD_AT;
    const by = Math.round(at - box.top);
    if (middle ? by === 0 : by >= 0 && box.top >= 0) return false;
    const byArrow = to > 0 && performance.now() - pressedAt > pressedFor;
    // On its way into view at once, from where it really is.
    if (byArrow) follow();
    const { transform, transition } = el.style;
    el.style.transition = "none";
    // A tall field has no middle iOS would settle for: it is shown as a low one, around the same middle.
    const low = middle && box.height > LOW ? ` scaleY(${LOW / box.height})` : "";
    const leave = byArrow ? standInFor(el) : undefined;
    if (leave) standing = el;
    el.style.transform = `translateY(${by}px)${low}`;
    // Whichever is first: a frame may be due before the timer, and would show the field up there.
    const timer = setTimeout(() => release?.(), leave ? time : 0);
    // What it is in may be scrolling: it stays where it is held all the same.
    let held = by;
    const keep = (): void => {
      if (standing !== el) return;
      const { top, height } = el.getBoundingClientRect();
      held += Math.round(at + box.height / 2 - (top + height / 2));
      el.style.transform = `translateY(${held}px)${low}`;
      drawing = requestAnimationFrame(keep);
    };
    let drawing = requestAnimationFrame(leave ? keep : () => release?.());
    release = () => {
      release = standing = undefined;
      clearTimeout(timer);
      cancelAnimationFrame(drawing);
      leave?.();
      el.style.transform = transform;
      void el.offsetHeight; // back in place before its own transition applies again, or it would glide
      el.style.transition = transition;
      if (to <= 0) return;
      if (!leave) follow();
      else {
        pan();
        watch();
      }
    };
    return true;
  };
  /** Another field while the keyboard is up: nothing else will bring it into view now. */
  const follow = (): void => {
    if (behind.size > 0) makeRoom(); // it may be on the page that was behind a sheet until now
    riding = [];
    if (!asking) leftAlone = atStart = false;
    if (!leftAlone) reveal(true);
    pan();
    movedAt = performance.now();
    watch();
  };

  /** Not with the next frame, which iOS may hold up: the keyboard goes meanwhile. Nor at once, as another field may get the focus still. */
  const goSoon = (): void => {
    setTimeout(() => {
      if (frame && !field() && !inFrame()) syncNow();
    });
  };
  /**
   * Safari tells nothing of a field that is taken off the page with the focus in it, as when the first message of a
   * chat is sent, and of its keyboard only half a second later. Watched only while there is such a field.
   */
  let typedIn: HTMLElement | undefined;
  const removedWatch = new MutationObserver(() => {
    if (!typedIn || typedIn.isConnected) return;
    lost = typedIn;
    lostAt = performance.now();
    watchField(undefined);
    queue();
    if (to > 0) goSoon();
  });
  const watchField = (el: HTMLElement | undefined): void => {
    if (!ios || el === typedIn) return;
    typedIn = el;
    removedWatch.disconnect();
    if (el) removedWatch.observe(root.ownerDocument.body, { childList: true, subtree: true });
  };

  const onFocus = (e: FocusEvent): void => {
    watchField(e.type === "focusin" && e.target instanceof HTMLElement && isTextEntry(e.target) ? e.target : undefined);
    if (turned) turned.rightAt = undefined;
    if (e.type === "focusout") {
      lostAt = performance.now();
      if (e.target instanceof HTMLElement && isTextEntry(e.target)) lost = e.target;
    }
    if (e.type === "focusin") {
      if (!isUnheard) {
        asked = 0;
        composes = false;
        freshUntil = performance.now() + COMES_MS;
      }
      // The layout has its field anew, and iOS tells of the bar only now.
      if (turned && !turned.field?.isConnected && turned.wrong.length === 0 && performance.now() < turned.at + ANEW_MS)
        turned.until = performance.now() + TOLD_MS;
      if (to === 0) refreshMode();
      const el = field();
      if (!asking) leftAlone = atStart = false;
      // A dialog may have it now, which stands on the root's variables.
      if (to > 0 && e.target instanceof HTMLElement) noteInside(e.target);
      if (ios && to === 0 && performance.now() - pressedAt > GESTURE_MS) left = el;
      if (el && !(ios && !documentMode && hold(el)) && to > 0) follow();
      if (el && performance.now() - pressedAt <= GESTURE_MS) expectBar(hadBar ? 0 : NO_KEYS_MS);
    }
    queue();
    if (ios && e.type === "focusout" && !e.relatedTarget && to > 0) goSoon();
  };
  const onWindowScroll = (): void => {
    if (!documentMode && to > 0) holdPan();
  };
  const onInput = (e: Event): void => {
    if (e.target !== document.activeElement || to <= 0) return;
    release?.();
    leftAlone = atStart = false;
    caretAt = performance.now();
    reveal(false); // the field may have grown a line
    pan();
  };

  // ---- dismissing ----------------------------------------------------------------------------
  /** The field that is to lose the focus as soon as the page is on its way down. */
  let leaving: HTMLElement | undefined;
  const lower = (): void => {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement) || !(isTextEntry(el) || inFrame()) || leaving) return;
    if (!ios || documentMode || to <= 0) {
      el.blur();
      return;
    }
    // iOS holds up the frame after a field has lost the focus. So the page is laid out and handed to the browser first,
    // and the field is let go of once that frame is out: the move is ready as soon as iOS draws again.
    stay();
    leaving = el;
    publish(DOWN);
    moveTo(0);
    requestAnimationFrame(() =>
      setTimeout(() => {
        const at = leaving;
        leaving = undefined;
        if (!at) return; // uninstalled
        if (at === document.activeElement) at.blur();
        setOff();
        queue();
      }),
    );
  };
  const keeps = (target: EventTarget | null): boolean =>
    target instanceof Element && target.closest(INTERACTIVE) !== null;

  /** The touch under way. `text`: it scrolls the text it is on, or selects in it. `fired`: what it does is settled. */
  let touch:
    | {
        readonly x: number;
        readonly y: number;
        readonly at: number;
        readonly target: EventTarget | null;
        text: boolean;
        fired: boolean;
        /** It was put down on something that glides. */
        readonly stops: boolean;
        /** It would drag the window. Not known before it has moved. */
        holds?: boolean;
      }
    | undefined;
  /**
   * Whether a drag belongs to what it started on and not to the page. A field is dragged on to scroll it,
   * to select in it and to move its caret; anywhere else a drag down from it is one like any other, and the
   * composer of a chat is where a person starts it. iOS tells of a caret it moved only once the finger is
   * up, so that one is known by where it began.
   */
  const dragKept = (from: NonNullable<typeof touch>): boolean => {
    const target = from.target;
    if (!(target instanceof Element)) return false;
    if (target.closest(`select, [${KEEP_KEYBOARD_ATTRIBUTE}]`)) return true;
    const el = field();
    if (!el?.contains(target)) return false;
    if (from.text || performance.now() - from.at > HELD_MS) return true;
    // With no text after it the caret has nowhere to go down to.
    if (el instanceof HTMLInputElement) return false;
    if (el instanceof HTMLTextAreaElement && el.selectionEnd === el.value.length) return false;
    const caret = caretLine(el);
    return (
      caret !== undefined &&
      Math.abs(from.x - caret.left) <= CARET_REACH &&
      from.y >= caret.top - CARET_REACH &&
      from.y <= caret.bottom + CARET_REACH
    );
  };
  /**
   * Whether a drag down takes a sheet along. The keyboard stays for it, and goes when the sheet does: gone at once it
   * would pull the sheet from under the finger. Where something in the sheet is scrolled, that is what the drag moves.
   */
  const dragsSheet = (target: EventTarget | null): boolean => {
    if (!(target instanceof Element)) return false;
    const sheet = target.closest(SHEET);
    if (!sheet) return false;
    for (let at: Element | null = target; at && at !== sheet; at = at.parentElement) if (at.scrollTop > 0) return false;
    return true;
  };
  /** Something under the finger scrolls, or is a control that is dragged. */
  const scrollsUnder = (target: EventTarget | null): boolean => {
    if (!(target instanceof Element)) return false;
    if (target.closest('input[type="range"], [role="slider"]')) return true;
    for (let at: Element | null = target; at && at !== document.body; at = at.parentElement) {
      if (at.scrollHeight <= at.clientHeight + 1 && at.scrollWidth <= at.clientWidth + 1) continue;
      if (/auto|scroll/.test(`${getComputedStyle(at).overflowX} ${getComputedStyle(at).overflowY}`)) return true;
    }
    return false;
  };
  /** The field has text selected (its handles are dragged) or is scrolled down (a drag scrolls it back up). */
  const holdsText = (el: HTMLElement): boolean =>
    el.scrollTop > 0 ||
    (el.closest(TEXT)?.scrollTop ?? 0) > 0 ||
    (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
      ? el.selectionStart !== el.selectionEnd
      : document.getSelection()?.isCollapsed === false);
  const glides = (target: EventTarget | null): boolean =>
    glided !== undefined &&
    performance.now() - glided.at < GLIDES_MS &&
    glided.area instanceof Node &&
    target instanceof Node &&
    glided.area.contains(target);
  const onTouchStart = (e: TouchEvent): void => {
    const t = e.touches[0];
    const el = field();
    const text = el !== undefined && e.target instanceof Node && el.contains(e.target) && holdsText(el);
    touch =
      t && e.touches.length === 1
        ? {
            x: t.clientX,
            y: t.clientY,
            at: performance.now(),
            target: e.target,
            text,
            fired: false,
            stops: glides(e.target),
          }
        : undefined;
    if (!(flight && to > 0)) pinned = pinned.filter((el) => !(e.target instanceof Node && el.contains(e.target)));
  };
  const onTouchMove = (e: TouchEvent): void => {
    const t = e.touches[0];
    if (!touch || touch.fired || !t || to <= 0 || options.dismissOnDrag === false) return;
    if (dragDismisses({ dx: t.clientX - touch.x, dy: t.clientY - touch.y })) {
      touch.fired = true;
      if (!dragKept(touch) && !dragsSheet(touch.target)) lower();
    }
  };
  /**
   * With the keyboard up iOS lets a finger drag the window itself wherever nothing under it scrolls: the
   * title bar comes along, and trembles as the window is put back. Heard only while the keyboard is up,
   * as a listener that may refuse makes every scroll wait for it.
   */
  const onWindowDrag = (e: TouchEvent): void => {
    const t = e.touches[0];
    if (!touch || !t || e.touches.length !== 1 || !e.cancelable || documentMode) return;
    if (pinched()) return;
    if (touch.holds === undefined) {
      if (Math.hypot(t.clientX - touch.x, t.clientY - touch.y) < 3) return; // still a tap
      touch.holds = !scrollsUnder(touch.target) && !dragKept(touch);
    }
    if (touch.holds) e.preventDefault();
  };
  let refusing = false;
  const refuse = (on: boolean): void => {
    if (on === refusing) return;
    refusing = on;
    if (on) document.addEventListener("touchmove", onWindowDrag, { passive: false });
    else document.removeEventListener("touchmove", onWindowDrag);
  };
  /** When the page gave a field the focus itself, until iOS tells of the keyboard for it. */
  let givenAt: number | undefined;
  /** None came the last time, as with one on the table: the page waits for iOS's word before it does anything. */
  let noneCame = false;
  let takingBack: ReturnType<typeof setTimeout> | undefined;
  /**
   * A tap on a field: the page gives it the focus itself. After a tap of its own iOS draws no frame of the page
   * for some 110 ms, and the keyboard is on its way by the next. After this one the page is laid out and handed to the
   * browser before the keyboard sets off, and stands at its start until iOS tells of it. In a field with text the page
   * puts the caret where iOS would have.
   */
  const give = (e: TouchEvent): void => {
    const el = ahead?.el;
    if (!el || to !== 0 || state.up || !touch || touch.fired || touch.stops || e.defaultPrevented || !e.cancelable)
      return;
    const at = e.changedTouches[0]!;
    if (el === field() || el !== fieldAt(touch.target) || performance.now() - touch.at > TAP_MS) return;
    if (!isTap({ dx: at.clientX - touch.x, dy: at.clientY - touch.y })) return;
    // An editor may be more than its text, and a number field shows what is no number without telling.
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
    if (el.validity.badInput || el.closest("[data-keyboard-own-tap]")) return;
    const caret = el.value === "" ? 0 : caretForTap(el, at.clientX, at.clientY);
    if (caret === undefined) return;
    e.preventDefault();
    if (el.value !== "" && (el.selectionStart !== caret || el.selectionEnd !== caret)) {
      el.setSelectionRange(caret, caret);
      ahead = undefined; // it was looked at with the caret elsewhere
    }
    const now = performance.now();
    el.focus({ preventScroll: true });
    el.click();
    if (field() !== el) return;
    givenAt = now;
    if (!noneCame) requestAnimationFrame(() => setOffEarly(el, now));
  };
  /**
   * The move is made ready and held: `confirm` lets it go. Never by a guess of when the keyboard comes, which is some 30
   * ms off. Until the keyboard sets off iOS shows no new picture of the page, so what goes sooner is seen to leap.
   */
  const setOffEarly = (el: HTMLElement, since: number): void => {
    if (givenAt !== since || field() !== el || state.up || to !== 0 || flight || raf || away) return;
    release?.();
    isEarly = true;
    forFrame = false;
    dueAt = since + LATEST_KEYS_MS + NONE_CAME_MS;
    moveTo(lastLift);
    dueAt = undefined;
    mark();
    clearTimeout(takingBack);
    takingBack = setTimeout(() => {
      if (!isEarly) return;
      givenAt = undefined;
      noneCame = true;
      moveTo(0);
      mark();
    }, LATEST_KEYS_MS);
  };
  /** iOS tells of the keyboard. */
  const confirm = (): void => {
    clearTimeout(takingBack);
    givenAt = undefined;
    noneCame = false;
    const left = startedAt - performance.now();
    if (isEarly && left > 0) {
      startedAt -= left;
      for (const part of flight?.parts ?? []) part.currentTime = Number(part.currentTime) + left;
    }
    isEarly = false;
  };

  const onTouchEnd = (e: TouchEvent): void => {
    if (e.touches.length > 0) return;
    give(e);
    touch = undefined;
    if (to <= 0) refuse(false); // the drag that put the keyboard away was still held
    if (!owed) return;
    owed = leftAlone = false;
    keepInView();
  };
  let tap: { x: number; y: number; id: number; target: EventTarget | null } | undefined;
  /** The last thing the person did, by finger or key. */
  let pressedAt = Number.NEGATIVE_INFINITY;
  let tappedAt = Number.NEGATIVE_INFINITY;
  /** How long after it a focus is still taken for its doing. */
  let pressedFor = PRESSED_MS;
  const onPress = (): void => {
    pressedAt = performance.now();
    pressedFor = PRESSED_MS;
    release?.();
  };
  const onKeyDown = (e: KeyboardEvent): void => {
    onPress();
    if (e.key !== "Tab" && e.key !== "Enter") pressedFor = TYPED_MS;
    if (to === 0) expectBar(0);
  };
  /** The field a finger is on, or the whole of an editor. */
  const fieldAt = (target: EventTarget | null): HTMLElement | undefined => {
    let found: HTMLElement | undefined;
    for (let el = target instanceof HTMLElement ? target : null; el; el = el.parentElement)
      if (isTextEntry(el)) found = el;
      else if (found) break;
    return found;
  };
  const onPointerDown = (e: PointerEvent): void => {
    onPress();
    tappedAt = pressedAt;
    // A tap on a field that still has the focus raises the keyboard with no `focusin`, and iOS pans the
    // page (see `hold`). Without the focus, the same tap is a focus like any other.
    if (left && to === 0 && e.target instanceof Node && left.contains(e.target)) left.blur();
    left = undefined;
    const pressed = e.pointerType === "touch" && to === 0 ? fieldAt(e.target) : undefined;
    // Not for an editor with text: what shows there goes by the caret, which this tap has yet to move. The look at
    // the old one would take the text somewhere else and back.
    if (pressed && !(pressed.closest(TEXT) && "value" in pressed && pressed.value))
      setTimeout(() => lookAhead(pressed));
    tap =
      e.pointerType === "touch" && to > 0
        ? { x: e.clientX, y: e.clientY, id: e.pointerId, target: e.target }
        : undefined;
  };
  const onPointerUp = (e: PointerEvent): void => {
    const start = tap;
    tap = undefined;
    if (!start || start.id !== e.pointerId || options.dismissOnTap === false || keeps(start.target)) return;
    if (isTap({ dx: e.clientX - start.x, dy: e.clientY - start.y })) lower();
  };

  // A page that goes inert (it is no longer the top of the stack) cannot keep the keyboard.
  const inertWatch = new MutationObserver(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.closest("[inert]")) active.blur();
  });
  inertWatch.observe(root.ownerDocument.body, { attributes: true, attributeFilter: ["inert"], subtree: true });

  viewport.addEventListener("resize", syncNow);
  viewport.addEventListener("scroll", syncNow);
  document.addEventListener("visibilitychange", onVisibility);
  document.addEventListener("focusin", onFocus);
  for (const type of CALLS) window.addEventListener(type, onCall, { capture: true, passive: true });
  document.addEventListener("focusout", onFocus);
  document.addEventListener("input", onInput);
  document.addEventListener("selectionchange", onSelection);
  document.addEventListener("scroll", onAreaScroll, { capture: true, passive: true });
  window.addEventListener("scroll", onWindowScroll, { passive: true });
  window.addEventListener("resize", queue);
  if (isIpad) {
    window.addEventListener("orientationchange", onTurn);
    for (const type of FOCUS) window.addEventListener(type, hush, true);
    document.addEventListener("focusin", leaveTurned, true);
    document.addEventListener("pointerdown", leaveTurned, true);
    for (const type of WORD) document.addEventListener(type, noteWord, true);
  }
  document.addEventListener("touchstart", onTouchStart, { passive: true });
  document.addEventListener("touchmove", onTouchMove, { passive: true });
  document.addEventListener("touchend", onTouchEnd, { passive: false }); // see `give`
  document.addEventListener("touchcancel", onTouchEnd, { passive: true });
  document.addEventListener("keydown", onKeyDown, { capture: true, passive: true });
  document.addEventListener("pointerdown", onPointerDown, { passive: true });
  document.addEventListener("pointerup", onPointerUp, { passive: true });
  queue();

  return () => {
    cancelAnimationFrame(raf);
    cancelAnimationFrame(frame);
    drop();
    keepLayers([]);
    refuse(false);
    leaving = givenAt = undefined;
    release?.();
    inertWatch.disconnect();
    removedWatch.disconnect();
    viewport.removeEventListener("resize", syncNow);
    viewport.removeEventListener("scroll", syncNow);
    stay();
    document.removeEventListener("visibilitychange", onVisibility);
    document.removeEventListener("focusin", onFocus);
    for (const type of CALLS) window.removeEventListener(type, onCall, { capture: true });
    document.removeEventListener("focusout", onFocus);
    document.removeEventListener("input", onInput);
    document.removeEventListener("selectionchange", onSelection);
    document.removeEventListener("scroll", onAreaScroll, { capture: true });
    clearTimeout(settle);
    clearTimeout(waiting);
    clearTimeout(takingBack);
    seen?.disconnect();
    window.removeEventListener("scroll", onWindowScroll);
    window.removeEventListener("resize", queue);
    window.removeEventListener("orientationchange", onTurn);
    for (const type of FOCUS) window.removeEventListener(type, hush, true);
    document.removeEventListener("focusin", leaveTurned, true);
    document.removeEventListener("pointerdown", leaveTurned, true);
    for (const type of WORD) document.removeEventListener(type, noteWord, true);
    turnedFrom = undefined;
    clearTimeout(turning);
    clearTimeout(doubting);
    other?.remove();
    document.removeEventListener("touchstart", onTouchStart);
    document.removeEventListener("touchmove", onTouchMove);
    document.removeEventListener("touchend", onTouchEnd);
    document.removeEventListener("touchcancel", onTouchEnd);
    document.removeEventListener("keydown", onKeyDown, { capture: true });
    document.removeEventListener("pointerdown", onPointerDown);
    document.removeEventListener("pointerup", onPointerUp);
    undoResize?.();
    isBarInDoubt = false;
    publish(DOWN);
    to = 0;
    isEarly = false;
    write(0, true);
    root.style.removeProperty("--keyboard-page-zoom");
    roomMakers.delete(makeRoomNow);
    lookers.delete(syncNow);
    document.removeEventListener("scroll", onScroll, { capture: true });
    probe.remove();
    fitStyle?.remove();
    installed.delete(root);
  };
}

/** For anything fixed to the bottom of the window (it sits in the layout viewport, under the keyboard). */
export const KEYBOARD_OFFSET = "var(--keyboard-inset, 0px)";

/**
 * The CSS a page needs next to the variables. 16px is the smallest text iOS will focus without
 * zooming the page in; `text-size-adjust` stops it enlarging text after a rotation. Which element
 * shrinks with the keyboard is up to the page: see `fit`.
 */
export const KEYBOARD_CSS = `
html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
input, textarea, select, [contenteditable]:not([contenteditable="false"]) { font-size: max(16px / var(--keyboard-page-zoom, 1), 1em); }
`;
