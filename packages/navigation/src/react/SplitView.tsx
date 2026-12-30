/**
 * The stack laid out in regions: each slot shows the deepest page that fills it. The same
 * stack as on a phone, so resizing the window never loses or reorders a page.
 */
import { type CSSProperties, type ReactNode, useLayoutEffect, useRef } from "react";
import { listenBelowBars } from "../bleed";
import { slotEntries } from "../layout";
import { avoidKeyboard } from "@veynode/keyboard";
import type { Entry } from "../match";
import { Page, PageShownContext, renderPage, usePreparedStack, useStackState } from "./context";
import { insetVars, type SafeArea } from "./safe-area";

export interface SplitViewProps {
  /**
   * Fill the view with `height: 100%`, not `100vh` or `100dvh`: the keyboard takes its room from the
   * view, and a fixed height inside cannot give any (the window then pans to the field instead).
   *
   * Arranges the slots; `slots.main` is the rendered page, or `undefined` when no page fills it.
   */
  readonly layout: (slots: Readonly<Record<string, ReactNode>>, entries: Readonly<Record<string, Entry>>) => ReactNode;
  /**
   * Slots whose page is built out of sight while a link to it is pressed (`prepare` of `Link`). It lies over the one
   * that is there, so the layout gives such a slot a box of its own: positioned, and not sized by the page.
   */
  readonly prepares?: readonly string[] | undefined;
  readonly renderPage?: ((entry: Entry) => ReactNode) | undefined;
  readonly className?: string | undefined;
  /** The view fills its parent (`height: 100%`); a parent without a height needs one here, e.g. `100dvh`. */
  readonly style?: CSSProperties | undefined;
  /**
   * The safe-area insets, as `--stack-inset-*` variables on the whole layout. Nothing is padded:
   * the layout pads its outer columns (a phone held sideways is wide enough to split, with the
   * notch at one side), and every column's title bar and `PageScroll` use the top and bottom.
   */
  readonly safeArea?: SafeArea | undefined;
}

const NONE: readonly string[] = [];
/** The page fills it. The same box before and after the click, so that nothing in it is laid out again. */
const OVER: CSSProperties = {
  position: "absolute",
  inset: 0,
  display: "grid",
  gridTemplate: "minmax(0, 1fr) / minmax(0, 1fr)",
};
const UNSEEN: CSSProperties = { ...OVER, visibility: "hidden" };

export function SplitView(props: SplitViewProps): ReactNode {
  const state = useStackState();
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const view = root.current;
    return view ? avoidKeyboard(view, (px) => (view.style.paddingBottom = px > 0 ? `${px}px` : "")) : undefined;
  }, []);
  useLayoutEffect(() => (root.current ? listenBelowBars(root.current) : undefined), []);
  const entries = slotEntries(state.stack);
  const prepared = slotEntries(usePreparedStack());
  const prepares = props.prepares ?? NONE;
  const slots: Record<string, ReactNode> = {};
  for (const [slot, entry] of Object.entries(entries)) {
    // Keyed by entry: another page in the same slot is a fresh mount, so no state leaks between them.
    const draw = (page: Entry): ReactNode => (
      <Page key={page.key} entry={page} render={props.renderPage ?? renderPage} />
    );
    if (!prepares.includes(slot)) {
      slots[slot] = draw(entry);
      continue;
    }
    const next = prepared[slot];
    const pages = next && next.key !== entry.key ? [entry, next] : [entry];
    slots[slot] = pages.map((page) => (
      <PageShownContext key={page.key} value={page === entry}>
        <div style={page === entry ? OVER : UNSEEN} inert={page !== entry}>
          {draw(page)}
        </div>
      </PageShownContext>
    ));
  }
  return (
    <div
      ref={root}
      data-split-view=""
      className={props.className}
      // An open overlay is modal: the pages behind it take no focus and no reader.
      inert={state.overlays.length > 0}
      style={{
        height: "100%",
        ...insetVars(props.safeArea),
        ...props.style,
        boxSizing: "border-box", // the keyboard takes its room as padding at the bottom
      }}
    >
      {props.layout(slots, entries)}
    </div>
  );
}
