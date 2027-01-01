/** As many elements as a slow phone styles anew in a part of a frame. */
const AT_ONCE = 120;
/** Not "", which is what React writes: it may say so itself of an element that has a mark of ours. */
const MARK = "part";

/** The elements of a page in groups of about `most`, each for one frame. What is around them is in none. */
export function partsOf(page: Element, most: number): Element[][] {
  const groups: Element[][] = [];
  let room = 0;
  const walk = (parent: Element): void => {
    for (const el of parent.children) {
      if (el.hasAttribute("inert")) continue;
      const size = el.getElementsByTagName("*").length + 1;
      if (size > most && el.childElementCount > 0) {
        walk(el);
        continue;
      }
      if (size > room) {
        groups.push([]);
        room = most;
      }
      groups.at(-1)!.push(el);
      room -= size;
    }
  };
  walk(page);
  return groups;
}

/**
 * Makes a page ready to be `inert`. That is inherited, so the browser styles all there is in the page anew for it, but
 * goes no deeper than where it finds it said already. So it is said of the parts first, some with each frame, and then
 * `done` says it of the page. Returns what takes the marks off again: once the page has it, or needs it no more.
 */
export function inertByParts(page: Element, done: () => void): () => void {
  const groups = partsOf(page, AT_ONCE);
  const marked: Element[] = [];
  let frame = 0;
  const next = (): void => {
    const group = groups.shift();
    if (!group) return done();
    for (const el of group) {
      if (el.hasAttribute("inert")) continue;
      el.setAttribute("inert", MARK);
      marked.push(el);
    }
    frame = requestAnimationFrame(next);
  };
  frame = requestAnimationFrame(next);
  return () => {
    cancelAnimationFrame(frame);
    for (const el of marked) if (el.getAttribute("inert") === MARK) el.removeAttribute("inert");
  };
}
