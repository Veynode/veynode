import {
  type ComponentType,
  createContext,
  memo,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { backTargetOf, type Mode } from "../layout";
import type { Entry, OverlayEntry } from "../match";
import type { Navigator, StackState } from "../navigator";
import { installKeyboard, type KeyboardOptions } from "@veynode/keyboard";
import { Ahead } from "./ahead";
import { holdFirstEntry } from "./first-entry";
import { Moves } from "./moves";

/** What a route's `view` should be for the React views: a component that gets its entry. */
export type PageComponent = ComponentType<{ readonly entry: Entry }>;
export type OverlayComponent = ComponentType<{
  readonly overlay: OverlayEntry;
  readonly close: () => void;
  /** For one without a frame (`bare`): it is closed and on its way off the screen, and calls `onGone` when it has left. */
  readonly closing: boolean;
  readonly onGone: () => void;
}>;

interface StackContextValue {
  readonly navigator: Navigator;
  readonly mode: Mode;
  readonly ahead: Ahead;
  readonly moves: Moves;
}

const StackContext = createContext<StackContextValue | null>(null);
const PageContext = createContext<Entry | null>(null);
/** Said by the view that places the pages. */
export const PageShownContext = createContext(true);
export const PageCoveredContext = createContext(false);

export interface StackProviderProps {
  readonly navigator: Navigator;
  /** Width in CSS pixels from which pages are laid out in regions. Default 600. */
  readonly breakpoint?: number | undefined;
  /** Force a mode instead of following the window width. */
  readonly mode?: Mode | undefined;
  /** Sets `document.title` from the top page. Pass `false` to leave the title alone. */
  readonly title?: false | ((state: StackState) => string) | undefined;
  /**
   * The soft keyboard: writes `--keyboard-inset` and friends on `<html>` (see `installKeyboard`).
   * Pass `false` to leave the keyboard to the app, or options to tune it.
   */
  readonly keyboard?: false | KeyboardOptions | undefined;
  readonly children: ReactNode;
}

export function StackProvider(props: StackProviderProps): ReactNode {
  const media = useMediaMode(props.breakpoint ?? 600);
  const mode = props.mode ?? media;
  const [ahead] = useState(() => new Ahead());
  const moves = useMemo(() => new Moves(props.navigator), [props.navigator]);
  const value = useMemo(
    () => ({ navigator: props.navigator, mode, ahead, moves }),
    [props.navigator, mode, ahead, moves],
  );
  const state = useSyncExternalStore(moves.subscribe, moves.get, moves.get);
  const keyboard = props.keyboard;
  useEffect(() => (keyboard === false ? undefined : installKeyboard(keyboard)), [keyboard]);
  useEffect(() => holdFirstEntry(props.navigator), [props.navigator]);
  const titleOf = props.title;
  useEffect(() => {
    if (titleOf === false || typeof document === "undefined") return;
    const title = titleOf ? titleOf(state) : (state.overlays.at(-1)?.config.title ?? state.stack.at(-1)?.title);
    if (title !== undefined) document.title = title;
  }, [state, titleOf]);
  return <StackContext.Provider value={value}>{props.children}</StackContext.Provider>;
}

function useMediaMode(breakpoint: number): Mode {
  const query = `(min-width: ${breakpoint}px)`;
  const subscribe = useMemo(
    () => (listener: () => void) => {
      if (typeof window === "undefined") return () => {};
      const list = window.matchMedia(query);
      list.addEventListener("change", listener);
      return () => list.removeEventListener("change", listener);
    },
    [query],
  );
  const get = (): Mode => (typeof window !== "undefined" && window.matchMedia(query).matches ? "split" : "stack");
  return useSyncExternalStore(subscribe, get, () => "split");
}

function useStackContext(): StackContextValue {
  const value = useContext(StackContext);
  if (!value) throw new Error("@veynode/navigation: wrap the app in <StackProvider>");
  return value;
}

export function useNavigator<N extends Navigator = Navigator>(): N {
  return useStackContext().navigator as N;
}

/** The navigator's state; re-renders on every move. For a part of it, `useOfStack`. */
export const useStackState = (): StackState => useOfStack((state) => state);

/**
 * What `read` makes of the navigator's state; re-renders only when that is another value. So it gives something that stays
 * the same: a string, a number, a yes or no, or an entry of the stack, and never an object or a list made anew.
 */
export function useOfStack<T>(read: (state: StackState) => T): T {
  const { moves } = useStackContext();
  const get = (): T => read(moves.get());
  return useSyncExternalStore(moves.subscribe, get, get);
}

export const useMoves = (): Moves => useStackContext().moves;

export function useMode(): Mode {
  return useStackContext().mode;
}

/** Where a link that is pressed says which pages to build. */
export const useAhead = (): Ahead => useStackContext().ahead;

/** The stack that a pressed link leads to, for its pages to be built out of sight. Empty when none is pressed. */
export function usePreparedStack(): readonly Entry[] {
  const { ahead } = useStackContext();
  return useSyncExternalStore(ahead.subscribe, ahead.get, ahead.get);
}

export function PageProvider(props: { readonly entry: Entry; readonly children: ReactNode }): ReactNode {
  return <PageContext.Provider value={props.entry}>{props.children}</PageContext.Provider>;
}

/** Drawn again when its entry is another one, not each time the view is. */
export const Page = memo(
  ({ entry, render }: { readonly entry: Entry; readonly render: (entry: Entry) => ReactNode }) => (
    <PageProvider entry={entry}>{render(entry)}</PageProvider>
  ),
);

export interface PageInfo {
  readonly entry: Entry;
  /** Where this page's back button goes in the current mode; `undefined` means show none. */
  readonly backTo: Entry | undefined;
  /** Closes this page and everything above it. */
  readonly goBack: () => void;
  /** This page is the top of the stack, or slides off the screen from there (in split mode: it is on screen). */
  readonly active: boolean;
}

/** The page a component is rendered in. Use it for back buttons and titles; never read the URL. */
export function usePage(): PageInfo {
  const entry = useContext(PageContext);
  if (!entry) throw new Error("@veynode/navigation: usePage() is only available inside a page");
  const { navigator, mode, moves } = useStackContext();
  const isLeaving = (): boolean => moves.leaving === entry.key;
  const backTo = useOfStack(({ stack, transition }) =>
    backTargetOf(isLeaving() ? transition.from : stack, entry, mode),
  );
  const active = useOfStack(
    ({ stack }) =>
      isLeaving() || (stack[entry.depth]?.key === entry.key && (mode === "split" || entry.depth === stack.length - 1)),
  );
  return { entry, backTo, active, goBack: () => navigator.up({ from: entry }) };
}

/**
 * Whether this page can be seen: unlike `active`, also while it slides, or a finger drags the one over it aside. For what
 * has to be there again by then.
 */
export const usePageShown = (): boolean => useContext(PageShownContext);

/**
 * Whether another page is over this one, or was until now and is still on its way off. On the way off this one is seen, but
 * what takes long to draw would hold up the move: it waits until this says no. Never on a wide screen.
 */
export const usePageCovered = (): boolean => useContext(PageCoveredContext);

/**
 * Whether this page is only built ahead, while its link is pressed: nobody has gone there yet. It changes in the click
 * itself, where `active` comes once the move is on the screen. For a page that is built in parts, to have them all by then.
 */
export function usePageAhead(): boolean {
  const entry = useContext(PageContext);
  if (!entry) throw new Error("@veynode/navigation: usePageAhead() is only available inside a page");
  const { navigator } = useStackContext();
  const get = (): boolean => !navigator.getState().stack.some(({ key }) => key === entry.key);
  return useSyncExternalStore(navigator.subscribe, get, get);
}

export function renderPage(entry: Entry): ReactNode {
  const View = entry.route.view as PageComponent | undefined;
  return View ? <View entry={entry} /> : null;
}
