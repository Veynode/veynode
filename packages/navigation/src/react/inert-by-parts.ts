/** As many elements as a slow phone styles anew in a part of a frame. */
const AT_ONCE = 120;
/** Not "", which is what React writes: it may say so itself of an element that has a mark of ours. */
const MARK = "part";

const sizeOf = (el: Element): number => el.getElementsByTagName("*").length + 1;

/** The elements of a page that are no larger than `most`, as large as they come. What is around them is not among them. */
export function partsOf(page: Element, most = AT_ONCE): Element[] {
  return [...page.children].flatMap((el) => {
    if (el.hasAttribute("inert")) return [];
    return sizeOf(el) > most && el.childElementCount > 0 ? partsOf(el, most) : [el];
  });
}

/** Parts in groups of about `most` elements, in their order: each group is for one frame. */
export function inGroups(parts: readonly Element[], most = AT_ONCE): Element[][] {
  const groups: Element[][] = [];
  let room = 0;
  for (const el of parts) {
    const size = sizeOf(el);
    if (size > room) {
      groups.push([]);
      room = most;
    }
    groups.at(-1)!.push(el);
    room -= size;
  }
  return groups;
}

const mark = (el: Element): void => {
  if (!el.hasAttribute("inert")) el.setAttribute("inert", MARK);
};
const unmark = (el: Element): void => {
  if (el.getAttribute("inert") === MARK) el.removeAttribute("inert");
};

/** Does one group with each frame, and then `done`. Returns what stops it. */
function eachFrame(groups: () => Element[][], act: (el: Element) => void, done?: () => void): () => void {
  let left: Element[][] | undefined;
  const next = (): void => {
    left ??= groups();
    const group = left.shift();
    if (!group) return done?.();
    group.forEach(act);
    frame = requestAnimationFrame(next);
  };
  let frame = requestAnimationFrame(next);
  return () => cancelAnimationFrame(frame);
}

/**
 * Makes a page ready to be `inert`. That is inherited, so the browser styles all there is in the page anew for it, but
 * goes no deeper than where it finds it said already. So it is said of the parts first, some with each frame, and then
 * `done` says it of the page. Returns what takes the marks off again: once the page has it, or needs it no more.
 */
export function inertByParts(page: Element, done: () => void): () => void {
  const parts = partsOf(page);
  const stop = eachFrame(() => inGroups(parts), mark, done);
  return () => {
    stop();
    parts.forEach(unmark);
  };
}

/** Before a page is `inert` no more: says it of its parts, which costs nothing while the page has it. */
export function holdParts(page: Element): void {
  if (page.hasAttribute("inert")) partsOf(page).forEach(mark);
}

/**
 * Lets go of the parts that `holdParts` held: the one with `first` at once, as it is about to have the focus, then those
 * on the screen, some with each frame, then the others. Returns what lets go of all that are left.
 */
export function releaseParts(page: Element, first: Element | undefined): () => void {
  const held = [...page.querySelectorAll(`[inert="${MARK}"]`)];
  if (held.length === 0) return () => {};
  const atOnce = first && held.find((el) => el.contains(first));
  if (atOnce) unmark(atOnce);
  const isSeen = (el: Element): boolean => {
    const { top, bottom } = el.getBoundingClientRect();
    return bottom > 0 && top < window.innerHeight;
  };
  const inOrder = (): Element[][] => {
    const seen = new Set(held.filter(isSeen));
    return inGroups([...seen, ...held.filter((el) => !seen.has(el))]);
  };
  const stop = eachFrame(inOrder, unmark);
  return () => {
    stop();
    held.forEach(unmark);
  };
}
