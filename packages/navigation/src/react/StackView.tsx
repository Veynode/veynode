/**
 * One page at a time. Every page in the stack stays mounted (lower ones hidden and inert), so
 * going up shows the page exactly as it was left, scroll and all, with nothing to restore.
 *
 * The moves it animates are judged from the stack (push, pop), never from which call caused
 * them. The page that leaves on a pop is kept in the same render as the new state and removed
 * when its animation ends, so no frame ever shows a stack without it: that was the flash.
 */
import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Entry } from "../match";
import type { StackState } from "../navigator";
import {
  PageCoveredContext,
  PageShownContext,
  renderPage,
  useNavigator,
  useMoves,
  usePreparedStack,
  Page,
  useStackState,
} from "./context";
import { avoidKeyboard, getKeyboardState, isTextEntry, subscribeKeyboard } from "@veynode/keyboard";
import type { BrowserInfo } from "@veynode/keyboard/window";
import { BARS_AWAY } from "../bleed";
import { browserSwipesBack, swipesFromAnywhere } from "../browser";
import { reducedMotion } from "../reduced-motion";
import { goesOn } from "../spring";
import { takesSideways } from "../takes-sideways";
import { useRunUnderBars } from "./bleed";
import { holdParts, inertByParts, releaseParts } from "./inert-by-parts";
import { pastWindow } from "./LonePage";
import { insetVars, raisedBy, type SafeArea } from "./safe-area";
import { type Layers, place, type Slide, SHADE_AT_REST, slide, undress } from "./slide";

export interface StackViewProps {
  readonly renderPage?: ((entry: Entry) => ReactNode) | undefined;
  /**
   * Animate moves made by the browser's own back and forward. Default true. Turn it off where
   * the browser animates its own swipe (Safari's edge swipe), or the page moves twice.
   */
  readonly animateHistory?: boolean | undefined;
  /**
   * Drag from the left edge to go up (in an app on an iPhone's home screen from anywhere, as in iOS's own), with touch or a pen. Default: wherever the browser has no swipe
   * of its own. A tab on iOS has one once there is something to go back to, Android always; both would move the page.
   */
  readonly swipeBack?: boolean | undefined;
  /**
   * The safe-area insets each page gets as `--stack-inset-*` variables. Pages are not padded:
   * content runs to the screen edges. Default: the device insets on all four edges.
   */
  readonly safeArea?: SafeArea | undefined;
  /**
   * Run the pages under the status bar and the address bar of a Safari tab (iOS 26 and later), where
   * the view fills the window. The insets grow by as much, so pages need nothing for it. Default true.
   */
  readonly edgeToEdge?: boolean | undefined;
  /**
   * A tab bar over the root pages. It belongs to them: it moves with the root page, and the page that
   * is pushed slides over it. It stays mounted from one tab to the next. Place it with
   * `position: absolute; bottom: 0` (`left`, `right`) and keep its content clear with
   * `--stack-inset-bottom`; its own background then runs to the bottom of the screen.
   */
  readonly tabBar?: ReactNode;
  /** How much of a root page the tab bar covers, a CSS length without the safe area: `"44px"`. */
  readonly tabBarHeight?: string | undefined;
  readonly className?: string | undefined;
  readonly style?: CSSProperties | undefined;
}

const EDGE = 28;
/** How far a finger goes before it is a swipe and not a tap or a scroll. */
const SLOP = 8;
/** A finger that has rested so long on what is not the edge is selecting text or lifting something. */
const REST_MS = 350;
/** The speed a finger lets go with is that of its last moments. */
const SPEED_MS = 80;
/**
 * The corners of the screen, for a page on the move that fills it: a little less than the inset at the top, on each
 * iPhone without a home button. None with one, and none where there is more of a browser around the page.
 *
 * None on Android, also in an installed app: the page ends at the system's bars there and not in the corners of the
 * screen, which no browser tells either (11px on a Pixel 6). Round ones would turn square as the page comes to rest.
 */
const CORNER = "max(0px, min(env(safe-area-inset-top, 0px) - 4px, env(safe-area-inset-bottom, 0px) * 9))";

function shouldAnimate(state: StackState, animateHistory: boolean): boolean {
  const { kind, animate, source } = state.transition;
  if (kind !== "push" && kind !== "pop") return false;
  if (animate !== undefined) return animate;
  if (source === "history" && !animateHistory) return false;
  return !reducedMotion();
}

/** How much of the tab bar's height the root page keeps clear of now, from 0 to 1. */
const TAB_BAR_SHARE = "--stack-tab-bar-share";

/** None once the keyboard comes. As it goes, from `most` down to `room`, back in thirds. */
function tabBarShare(room: number, most: number): number {
  if (room <= 0) return 1;
  const left = room / most;
  return left > 2 / 3 ? 0 : left > 1 / 3 ? 0.33 : 0.67;
}

/**
 * A page comes and goes in a box of its own, one for each depth, and as many are always there. With pages beside each
 * other the browser styles anew what is in those that stay, as they are the last or the only one all at once: half of a
 * long list, in the frame in which the page over it has gone.
 */
const BOXES = 4;

/** No height, so it takes no touches beside the bar; above the root page (both at 0), under every other. */
const BAR: CSSProperties = { position: "absolute", left: 0, right: 0, bottom: 0, height: 0, zIndex: 0 };

/** Over all of a page that moves away. It is always there: for an element that is put in, all beside it is styled anew. */
const SHIELD: CSSProperties = { position: "absolute", inset: 0, zIndex: 2147483647 };

const layerBase: CSSProperties = {
  position: "absolute",
  inset: 0,
  boxSizing: "border-box",
  overflow: "hidden",
  display: "flex",
  flexDirection: "column",
  touchAction: "pan-y pinch-zoom", // without the second a page zoomed in on its title bar could not be zoomed out
  background: "var(--stack-page-bg, Canvas)",
};

/**
 * The pages under the top one stay painted, fully transparent, and are not hidden: `visibility` is inherited, so all there
 * is in a page would be styled anew as a move begins, once for the page that is two below then, and once more on the way
 * back. `inert` keeps them out of reach. The one right under the top has a layer of its own, as it is seen again within a
 * frame of the browser's own back gesture. Only a page that is built ahead is hidden.
 */
function shown(visible: boolean, next: boolean, isAhead = false): CSSProperties {
  if (visible) return { visibility: "visible" };
  if (isAhead) return { visibility: "hidden" };
  return next ? { visibility: "visible", opacity: 0, willChange: "opacity" } : { visibility: "visible", opacity: 0 };
}

/** Longer than an overlay is on its way. */
const OVERLAY_MS = 450;

/**
 * Whether the pages are `inert` under an overlay: once it is there, as the browser styles all there is in the page anew for
 * that, in the very frame in which the overlay would set off. Until then a shield keeps fingers from them, and what has
 * the focus loses it at once, as it would by `inert`. Under one that is there from the start they are so at once.
 */
function useUnderOverlay(root: RefObject<HTMLElement | null>, isUnder: boolean): boolean {
  const [isOut, setIsOut] = useState(isUnder);
  if (!isUnder && isOut) setIsOut(false);
  useEffect(() => {
    if (!isUnder) return undefined;
    const active = document.activeElement;
    // After the overlay has noted what it gives the focus back to, and has taken it if it does.
    if (active instanceof HTMLElement && root.current?.contains(active)) active.blur();
    const timer = setTimeout(() => setIsOut(true), OVERLAY_MS);
    return () => clearTimeout(timer);
  }, [isUnder, root]);
  return isUnder && isOut;
}

export function StackView(props: StackViewProps): ReactNode {
  const state = useStackState();
  const navigator = useNavigator();
  const moves = useMoves();
  const animated = shouldAnimate(state, props.animateHistory ?? true);
  const [doneSeq, setDoneSeq] = useState(-1);
  const [inertSeq, setInertSeq] = useState(-1);
  const [dragging, setDragging] = useState(false);
  const layers = useRef(new Map<string, HTMLDivElement>());
  const bar = useRef<HTMLDivElement>(null);
  /** What moves with a page: its layer, and the tab bar with a root page. */
  const partsOf = (entry: Entry | undefined): HTMLElement[] =>
    [entry && layers.current.get(entry.key), entry?.depth === 0 ? bar.current : undefined].filter((el) => el != null);
  const shade = useRef<HTMLDivElement>(null);
  /** The slide that runs, or holds its pages at its end. */
  const running = useRef<Slide | undefined>(undefined);
  /** That slide was begun before React knew of the move: whether a state is the one it was begun for. */
  const ahead = useRef<((state: StackState) => boolean) | undefined>(undefined);
  /** What a finger holds. */
  const held = useRef<Layers | undefined>(undefined);
  const root = useRef<HTMLDivElement>(null);
  const pages = useRef<HTMLDivElement>(null);
  const past = useRef(0);
  const placeEnd = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    const [view, inner] = [root.current, pages.current];
    if (!view || !inner) return undefined;
    let room = 0;
    let most = 0;
    /** The page that was in front as the keyboard came. */
    let cameTo: HTMLElement | null = null;
    const front = (): HTMLElement | null => inner.querySelector<HTMLElement>(":scope > * > [data-stack-top]");
    const own = getComputedStyle(view);
    const safe =
      own.getPropertyValue("--keyboard-safe-bottom") ||
      own.getPropertyValue("--stack-safe-bottom") ||
      "env(safe-area-inset-bottom, 0px)";
    /**
     * For the pages. While they move only for the one that is seen: each of these is inherited by all there is in a page,
     * which is styled anew for it, and that takes longer than a frame for all of the pages. On the way from one page to
     * another two are seen.
     */
    const tell = (name: string, value: string | undefined, isAtRest: boolean): void => {
      const top = front();
      if (!isAtRest && top && top === cameTo) {
        // Taken away it would have what the others still have: it gets what there is without a keyboard.
        const without = (): string => getComputedStyle(view).getPropertyValue(name) || "initial";
        top.style.setProperty(name, value ?? without());
        return;
      }
      if (value === undefined) inner.style.removeProperty(name);
      else inner.style.setProperty(name, value);
      // The page has it from there now, and so has one that comes over it.
      for (const page of inner.querySelectorAll<HTMLElement>(":scope > * > [data-stack-page]"))
        page.style.removeProperty(name);
    };
    const end = (isAtRest = true): void => {
      // What the browser took off the view itself, where it makes the room for the keyboard (Android).
      const { height, lift } = getKeyboardState();
      const taken = lift === 0 ? height : 0;
      const under = room + taken;
      inner.style.bottom = `${room - past.current}px`;
      // The pages end at the keyboard then, and not with the window.
      tell(BARS_AWAY, room > 0 ? "0px" : undefined, isAtRest);
      // The tab bar stays where it is and the keyboard comes over it; the pages end where the keyboard starts.
      if (bar.current) {
        bar.current.style.bottom = `${-under}px`;
        if (under > 0) bar.current.style.setProperty("--keyboard-safe-bottom", safe);
        else bar.current.style.removeProperty("--keyboard-safe-bottom");
        // Nor does a root page keep clear of it then. In steps, not by the frame: the page is laid out for each.
        const share = taken > 0 ? 0 : tabBarShare(room, most);
        tell(TAB_BAR_SHARE, share < 1 ? `${share}` : undefined, isAtRest);
      }
    };
    placeEnd.current = end;
    end();
    // Where the page is lifted, `avoidKeyboard` says so.
    const unsubscribe = subscribeKeyboard(() => {
      if (room === 0 && getKeyboardState().lift === 0) end();
    });
    const stop = avoidKeyboard(
      view,
      (px, isAtRest) => {
        if (room === 0) cameTo = front();
        most = px > room || px === 0 ? px : most;
        room = px;
        end(isAtRest);
      },
      front,
    );
    return () => {
      unsubscribe();
      stop();
    };
  }, []);
  const bleed = useRunUnderBars(root, props.edgeToEdge ?? true);
  useLayoutEffect(() => {
    past.current = bleed.bottom;
    placeEnd.current();
  }, [bleed.bottom]);
  const focusBefore = useRef(new Map<string, Element>());
  const prevTop = useRef<Entry | undefined>(undefined);

  const top = state.stack.at(-1);
  const under = state.stack.at(-2);
  const inTransition = animated && doneSeq !== state.seq;
  const leaving =
    inTransition && state.transition.kind === "pop"
      ? state.transition.from.filter((e) => !state.stack.some((s) => s.key === e.key))
      : [];
  const leavingTop = leaving.at(-1);
  const below = inTransition && state.transition.kind === "push" ? state.transition.from.at(-1) : undefined;
  /** The page that the top one came over, until it is `inert`: for some frames longer than the move. */
  const covered =
    animated && inertSeq !== state.seq && state.transition.kind === "push" ? state.transition.from.at(-1) : undefined;

  const isOutOfReach = useUnderOverlay(root, state.overlays.length > 0);

  const rendered = [...state.stack, ...leaving];
  const prepared = usePreparedStack().at(-1);
  if (prepared && !rendered.some(({ key }) => key === prepared.key)) rendered.push(prepared);
  const vars = insetVars(props.safeArea, bleed);
  const rootVars =
    props.tabBarHeight === undefined
      ? vars
      : insetVars(raisedBy(props.safeArea, `(${props.tabBarHeight}) * var(${TAB_BAR_SHARE}, 1)`), bleed);

  const shadeRef = useCallback((el: HTMLDivElement | null) => {
    shade.current = el;
    if (el) el.style.cssText = SHADE_AT_REST;
  }, []);
  const layersOf = (front: Entry, behind: Entry | undefined): Layers | undefined => {
    const el = layers.current.get(front.key);
    if (!el) return undefined;
    return { front: el, behind: partsOf(behind), shade: shade.current, cover: front.route.phone === "cover" };
  };
  /** Sets two pages going, from where the move before has brought them. It ends that one. */
  const start = (front: Entry, behind: Entry | undefined, to: 0 | 1): boolean => {
    const parts = layersOf(front, behind);
    if (!parts) return false;
    const before = running.current;
    const reached = parts.behind[0] && before?.placeOf(parts.behind[0]);
    const from = {
      place: before?.placeOf(parts.front) ?? 1 - to,
      speed: before?.front === parts.front ? before.now().speed : 0,
      behind: reached === undefined ? undefined : Math.min(0, reached),
    };
    before?.stop();
    running.current = slide(parts, front.depth, to, from);
    return true;
  };

  // Edge swipe: drag the top page, reveal the one under it, and go up without a second animation.
  const drag = useRef<{
    id: number;
    x0: number;
    y0: number;
    t0: number;
    /** Where the page was as the finger took it: it may take one that still comes in. */
    base: number;
    x: number;
    width: number;
    atEdge: boolean;
    started: boolean;
    /** The last places of the finger. */
    trail: { readonly t: number; readonly x: number }[];
  } | null>(null);
  // Before the focus goes back into the page.
  useLayoutEffect(() => {
    const page = top && layers.current.get(top.key);
    return page && releaseParts(page, focusBefore.current.get(top.key));
  }, [state.seq]);

  useLayoutEffect(() => {
    const isBegun = inTransition && ahead.current?.(state) === true;
    ahead.current = undefined;
    drag.current = null;
    setDragging(false);
    if (held.current) undress(held.current);
    held.current = undefined;

    const previous = prevTop.current;
    prevTop.current = top;
    if (state.transition.kind === "push" && previous && document.activeElement) {
      focusBefore.current.set(previous.key, document.activeElement);
    }
    // Going back over several pages skips some: the element would keep all of its page.
    for (const key of focusBefore.current.keys())
      if (!state.stack.some((entry) => entry.key === key)) focusBefore.current.delete(key);
    if (top) {
      const saved = focusBefore.current.get(top.key);
      focusBefore.current.delete(top.key);
      const el = layers.current.get(top.key);
      if (state.transition.kind === "pop" && saved instanceof HTMLElement && saved.isConnected && !isTextEntry(saved))
        saved.focus({ preventScroll: true });
      else if (state.transition.kind !== "initial" && state.transition.kind !== "none") {
        // A field in the new page that asked for focus has it by now, and keeps it.
        if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
      }
    }

    if (!inTransition || !top) {
      running.current?.stop();
      running.current = undefined;
      return;
    }
    if (!isBegun) {
      const isPush = state.transition.kind === "push";
      const front = isPush ? top : leavingTop;
      if (front) start(front, isPush ? below : top, isPush ? 0 : 1);
    }
    const seq = state.seq;
    void (running.current?.finished ?? Promise.resolve()).then(
      () => setDoneSeq((d) => Math.max(d, seq)),
      () => {}, // stopped by another move, which has put the pages where they belong
    );
  }, [state.seq]);

  // A move between pages that are there already, as on each Back, begins before React has drawn it.
  useLayoutEffect(() => {
    const begin = (next: StackState): number | undefined => {
      const ownFor = move(next);
      const leaves = ownFor !== undefined && top && !next.stack.some(({ key }) => key === top.key);
      moves.leaves(leaves ? top.key : undefined);
      return ownFor;
    };
    const move = (next: StackState): number | undefined => {
      const shown = next.stack.at(-1);
      const page = shown && shown.key !== top?.key ? layers.current.get(shown.key) : undefined;
      if (page) holdParts(page);
      if (held.current || !shouldAnimate(next, props.animateHistory ?? true)) return undefined;
      if (ahead.current?.(next)) return running.current?.ownFor() ?? 0;
      const goal = next.stack.at(-1);
      const isPush = next.stack.length === state.stack.length + 1 && next.stack.at(-2)?.key === top?.key;
      const isPop = next.stack.length === state.stack.length - 1 && goal?.key === under?.key;
      if (!goal || !top || !(isPush || isPop) || !layers.current.has(goal.key)) return undefined;
      if (!(isPush ? start(goal, top, 0) : start(top, goal, 1))) return undefined;
      for (const el of partsOf(goal)) {
        el.style.visibility = "visible";
        el.style.opacity = "";
      }
      ahead.current = ({ seq }) => seq === next.seq;
      return running.current?.ownFor() ?? 0;
    };
    return moves.beginWith(begin);
  });

  // The page behind holds its last frame until it is out of view, or it jumps back for a frame. Then
  // it is let go, or the hold would win over the finger in the next swipe.
  useLayoutEffect(() => {
    if (inTransition || ahead.current) return;
    running.current?.stop();
    running.current = undefined;
    moves.leaves(undefined);
  }, [inTransition]);
  useEffect(() => () => moves.leaves(undefined), [moves]);

  const coveredKey = covered?.key;
  useLayoutEffect(() => {
    const page = inTransition || coveredKey === undefined ? undefined : layers.current.get(coveredKey);
    return page && inertByParts(page, () => setInertSeq(state.seq));
  }, [inTransition, coveredKey, state.seq]);

  useLayoutEffect(() => {
    if (swipesFromAnywhere(window.navigator as BrowserInfo)) root.current?.style.setProperty("--stack-corner", CORNER);
  }, []);
  /** Away from the edge a finger is mostly there to scroll, and has to mean it. */
  const isSideways = (d: { x0: number; y0: number; atEdge: boolean }, at: { clientX: number; clientY: number }) => {
    const dx = at.clientX - d.x0;
    const dy = Math.abs(at.clientY - d.y0);
    return d.atEdge ? dx > dy : dx > 3 && dx > dy * 1.7;
  };
  const swipeEnabled = props.swipeBack !== false && under !== undefined && top?.route.phone === "push";
  const leftToBrowser = (): boolean =>
    props.swipeBack === undefined && browserSwipesBack(window.navigator as BrowserInfo, window.history.length);

  // What scrolls inside a page does not keep to the `touch-action` of its layer: the browser would take the finger
  // for a scroll and cancel the pointer. Only this tells it otherwise, from the first move on, and React listens
  // passively. No listener where there is no swipe: a scroll has to wait for it.
  useEffect(() => {
    const view = root.current;
    if (!view || !swipeEnabled || leftToBrowser()) return undefined;
    const onTouchMove = (e: TouchEvent): void => {
      const d = drag.current;
      const finger = e.touches[0];
      if (!d || !finger || !e.cancelable) return;
      // Whoever is touched has taken the finger, for a tab that is dragged or lines that scroll.
      if (!d.started && e.defaultPrevented) drag.current = null;
      else if (d.started || isSideways(d, finger)) e.preventDefault();
    };
    view.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => view.removeEventListener("touchmove", onTouchMove);
  }, [swipeEnabled, props.swipeBack]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    // One that has let go already, and waits for the browser's back to land, is not taken again.
    if (!swipeEnabled || e.pointerType === "mouse" || !e.isPrimary || ahead.current) return;
    // A drag that starts in a text field selects text or moves the caret; it is not a swipe.
    if (isTextEntry(e.target)) return;
    if (leftToBrowser()) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const target = e.target as Element;
    const atEdge = e.clientX - rect.left <= EDGE;
    if (!atEdge) {
      if (!swipesFromAnywhere(window.navigator as BrowserInfo)) return;
      if (
        getSelection()?.isCollapsed === false ||
        takesSideways(target, layers.current.get(top.key), '[draggable="true"]')
      )
        return;
    }
    // It does something of its own with every touch, as a remote screen does.
    if (getComputedStyle(target).touchAction === "none") return;
    // Only watched for now: a captured pointer would take the click from a back button at the edge.
    drag.current = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      t0: e.timeStamp,
      base: 0,
      x: 0,
      width: rect.width || 1,
      atEdge,
      started: false,
      trail: [],
    };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !top) return;
    const dx = e.clientX - d.x0;
    if (!d.started) {
      if (Math.max(Math.abs(dx), Math.abs(e.clientY - d.y0)) < SLOP) return;
      const parts = layersOf(top, under);
      if (!parts || !isSideways(d, e) || (!d.atEdge && e.timeStamp - d.t0 > REST_MS)) {
        drag.current = null; // a scroll, or a drag the other way
        return;
      }
      d.started = true;
      d.base = Math.max(0, running.current?.placeOf(parts.front) ?? 0);
      running.current?.stop();
      running.current = undefined;
      // It follows from here on, as iOS's do: what the finger went before would be a jump. Its speed counts, though.
      d.trail = [{ t: d.t0, x: d.base - dx / d.width }];
      d.x0 = e.clientX;
      held.current = parts;
      setDoneSeq((done) => Math.max(done, state.seq));
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // The pointer is already gone; the drag simply ends on the next up or cancel.
      }
      setDragging(true);
    }
    d.x = Math.min(1, Math.max(0, d.base + (e.clientX - d.x0) / d.width));
    d.trail = [...d.trail.filter(({ t }) => e.timeStamp - t < SPEED_MS), { t: e.timeStamp, x: d.x }];
    if (held.current) place(held.current, top.depth, d.x);
  };
  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>): void => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const parts = held.current;
    held.current = undefined;
    if (!d.started || !top || !under || !parts) return;
    const first = d.trail.find(({ t }) => e.timeStamp - t < SPEED_MS);
    const speed = first && e.timeStamp > first.t ? ((d.x - first.x) / (e.timeStamp - first.t)) * 1000 : 0;
    const from = { place: d.x, speed };
    if (e.type === "pointerup" && goesOn(d.x, speed)) {
      running.current = slide(parts, top.depth, 1, from);
      // The browser's back lands later than it is asked for: the pages run on meanwhile, and hold at the end.
      ahead.current = ({ transition, stack }) =>
        transition.kind === "pop" && stack.at(-1)?.key === under.key && transition.from.at(-1)?.key === top.key;
      if (navigator.up({ animate: true })) return;
      ahead.current = undefined;
      running.current.stop();
    }
    const back = slide(parts, top.depth, 0, from);
    running.current = back;
    void back.finished.then(
      () => {
        if (running.current !== back) return;
        back.stop();
        running.current = undefined;
        setDragging(false);
      },
      () => {}, // taken by a finger or by another move
    );
  };

  const isVisible = (entry: Entry): boolean =>
    entry.key === top?.key ||
    entry.key === leavingTop?.key ||
    entry.key === below?.key ||
    (dragging && entry.key === under?.key) ||
    // a cover page leaves the page under it in view
    (top?.route.phone === "cover" && entry.key === under?.key);
  /**
   * The page that was on top, until it is `inert`. The browser styles all there is in a page anew for that, for longer than
   * a frame: it comes once the page is out of view, a part with each frame, and the move begins without. Until then the page
   * has a shield over it.
   */
  const isShielded = (entry: Entry): boolean =>
    entry.key !== top?.key && (entry.key === covered?.key || entry.key === leavingTop?.key);
  const isUnderShield = state.overlays.length > 0 && !isOutOfReach;
  /** One that leaves has nothing more to draw either. One that is built ahead does, and one that comes in. */
  const isCovered = (entry: Entry): boolean =>
    entry.key === top?.key ? inTransition && state.transition.kind === "pop" : entry !== prepared;
  const rootEntry = state.stack[0];
  const drawn = (entry: Entry): ReactNode => {
    const isTop = entry.key === top?.key;
    const z = leaving.includes(entry) ? 1000 + entry.depth : entry.depth;
    return (
      <div
        key={entry.key}
        ref={(el) => {
          if (el) layers.current.set(entry.key, el);
          else layers.current.delete(entry.key);
        }}
        data-stack-page={entry.name}
        data-stack-depth={entry.depth}
        data-stack-top={isTop ? "" : undefined}
        tabIndex={-1}
        inert={!isTop && !isShielded(entry)}
        aria-hidden={!isTop}
        style={{
          ...layerBase,
          ...(entry.depth === 0 ? rootVars : vars),
          zIndex: z,
          ...shown(isVisible(entry), entry.key === under?.key, entry === prepared && !state.stack.includes(entry)),
          outline: "none",
        }}
      >
        <PageShownContext value={isVisible(entry)}>
          <PageCoveredContext value={isCovered(entry)}>
            <Page entry={entry} render={props.renderPage ?? renderPage} />
          </PageCoveredContext>
        </PageShownContext>
        <div style={{ ...SHIELD, display: isShielded(entry) ? "block" : "none" }} />
      </div>
    );
  };

  return (
    <div
      ref={root}
      className={props.className}
      // An open overlay is modal: the pages behind it take no focus and no reader.
      inert={isOutOfReach}
      style={{
        position: "relative",
        overflow: bleed.bottom > 0 ? "visible" : "hidden",
        height: "100%",
        ...props.style,
      }}
      data-stack-view=""
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      {/* Ends above the keyboard, so a bar at the foot of a page rides up with it. */}
      <div ref={pages} style={pastWindow(bleed)}>
        {Array.from({ length: Math.max(BOXES, ...rendered.map(({ depth }) => depth + 1)) }, (_, depth) => (
          <div key={depth} style={{ display: "contents" }}>
            {rendered.filter((entry) => entry.depth === depth).map(drawn)}
          </div>
        ))}
        {/* Always there: one that comes has the browser style what is beside it anew. */}
        <div data-stack-shield="" style={{ ...SHIELD, display: isUnderShield ? "block" : "none" }} />
        {props.tabBar !== undefined && rootEntry && (
          <div
            ref={(el) => {
              bar.current = el;
              placeEnd.current();
            }}
            data-stack-tab-bar=""
            inert={rootEntry.key !== top?.key}
            style={{ ...BAR, ...vars, ...shown(isVisible(rootEntry), rootEntry.key === under?.key) }}
          >
            {props.tabBar}
          </div>
        )}
        {/* Last, so that it is over the page behind at the same height. Its style is that of `slide`. */}
        <div ref={shadeRef} aria-hidden="true" />
      </div>
    </div>
  );
}
