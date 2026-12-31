import {
  type AnchorHTMLAttributes,
  type HTMLAttributes,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
} from "react";
import { INSET_SPACER_ATTRIBUTE, isTextEntry, restsAtEnd, scrollersOf } from "@veynode/keyboard";
import type { Navigator } from "../navigator";
import { useAhead, useMode, useNavigator, usePage } from "./context";

export interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  /** An app URL, best from `navigator.href(name, params)`. */
  readonly to: string;
  readonly replace?: boolean | undefined;
  /**
   * The page is built while the link is still pressed, out of sight, so that one that takes a while is there at once on
   * the click: by `StackView`, and by `SplitView` in the slots it `prepares`. Without a click it goes again: not for a page that does something by being opened.
   */
  readonly prepare?: boolean | undefined;
}

/**
 * `data-followed` of a link is `there` as long as the page it led to is open over it, and `back` from the moment that
 * leaves: a list shows with it which row one came from, as iOS does. Not through React, which draws the list later.
 */
function follow(link: HTMLElement, navigator: Navigator, go: () => void): void {
  const before = navigator.getState().stack.length;
  go();
  const { stack } = navigator.getState();
  const page = stack.at(-1);
  if (stack.length <= before || !page) return;
  link.dataset["followed"] = "there";
  const unlisten = navigator.subscribe(() => {
    if (navigator.getState().stack.some(({ key }) => key === page.key)) return;
    unlisten();
    link.dataset["followed"] = "back";
  });
}

/** A real anchor: middle click and Cmd-click open a new tab, a plain click navigates in place. */
export function Link({ to, replace, prepare, onClick, onPointerDown, ...rest }: LinkProps): ReactNode {
  const navigator = useNavigator();
  const ahead = useAhead();
  const mode = useMode();
  const press = (e: PointerEvent<HTMLAnchorElement>): void => {
    onPointerDown?.(e);
    if (!prepare || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    ahead.press(navigator.stackAt(to), e);
  };
  const handle = (e: MouseEvent<HTMLAnchorElement>): void => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if ((rest.target && rest.target !== "_self") || rest.download !== undefined) return;
    e.preventDefault();
    const go = (): void => navigator.navigate(to, { replace });
    // Only where the page comes over the link.
    if (mode === "stack") follow(e.currentTarget, navigator, go);
    else go();
  };
  return <a {...rest} href={navigator.createHref(to)} onClick={handle} onPointerDown={press} />;
}

const scrollMemory = new WeakMap<Navigator, Map<string, number>>();

export interface PageScrollProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * End with a spacer of the bottom safe-area inset, so the last row scrolls clear of the home
   * indicator (or a floating tab bar) while the content still runs under it. Default true.
   */
  readonly bottomInset?: boolean | undefined;
  /**
   * `end` for a chat: it opens at its last row, and stays there as the keyboard comes and as
   * the screen turns. Default `start`.
   */
  readonly anchor?: "start" | "end" | undefined;
}

/**
 * The scroll container of a page. Its position is kept per page, so a page that is mounted
 * again (another session in the same slot and back) opens where it was left. It fills to the
 * screen edges; put a sticky title bar inside it to let content scroll under the top edge too.
 */
export function PageScroll({ bottomInset, anchor, children, ...props }: PageScrollProps): ReactNode {
  const navigator = useNavigator();
  const { entry } = usePage();
  const ref = useRef<HTMLDivElement>(null);
  let memory = scrollMemory.get(navigator);
  if (!memory) {
    memory = new Map();
    scrollMemory.set(navigator, memory);
  }
  const saved = memory;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const toEnd = (): void => {
      el.scrollTop = el.scrollHeight;
    };
    const kept = saved.get(entry.key);
    if (kept !== undefined) el.scrollTop = kept;
    else if (anchor === "end") toEnd();
    else el.scrollTop = 0;
    if (anchor !== "end") {
      const keep = (): void => void saved.set(entry.key, el.scrollTop);
      el.addEventListener("scroll", keep, { passive: true });
      return () => el.removeEventListener("scroll", keep);
    }

    // A chat at its end has no position to keep: in another width the same number is another row.
    // Only the reader leaves the end. A scroll event that comes with a new size is the layout's: iOS
    // turns the screen in several steps, each of which moves the rows.
    let atEnd = kept === undefined;
    const size = (): string => `${el.clientWidth} ${el.clientHeight} ${el.scrollHeight}`;
    let last = size();
    const onScroll = (): void => {
      const now = size();
      if (now === last) atEnd = restsAtEnd(el);
      last = now;
      if (atEnd) saved.delete(entry.key);
      else saved.set(entry.key, el.scrollTop);
    };
    const onDrag = (): void => {
      atEnd = false;
    };
    const onDrop = (): void => {
      atEnd = restsAtEnd(el);
    };
    const resized = new ResizeObserver(() => {
      // A field among the rows that is being typed in stays in view instead (see `installKeyboard`).
      const active = document.activeElement;
      const typing = active instanceof HTMLElement && el.contains(active) && isTextEntry(active);
      if (atEnd && !(typing && scrollersOf(active).includes(el))) toEnd();
    });
    resized.observe(el);
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("touchmove", onDrag, { passive: true });
    el.addEventListener("touchend", onDrop, { passive: true });
    el.addEventListener("touchcancel", onDrop, { passive: true });
    return () => {
      resized.disconnect();
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("touchmove", onDrag);
      el.removeEventListener("touchend", onDrop);
      el.removeEventListener("touchcancel", onDrop);
    };
    // `anchor` says where a page opens, not where it is moved to later.
  }, [entry.key, saved]);
  // Not `column-reverse`, which would hold the end by itself: Safari then loses a sticky title bar
  // inside when the page is mounted during a rotation (seen on iOS 27.3).
  return (
    <div
      {...props}
      data-page-scroll=""
      data-keyboard-scroll={anchor === "end" ? "end" : ""}
      ref={ref}
      style={{ flex: 1, minHeight: 0, overflow: "auto", overscrollBehavior: "contain", ...props.style }}
    >
      {children}
      {(bottomInset ?? true) && (
        <div
          aria-hidden="true"
          {...{ [INSET_SPACER_ATTRIBUTE]: "" }}
          style={{ height: "var(--stack-inset-bottom, 0px)", flex: "none" }}
        />
      )}
    </div>
  );
}
