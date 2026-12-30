/** Where the reader is inside a row that is higher than the view, as a long answer is. */

/** What begins on a line of its own: at another width all of it is still there, only higher or lower. */
const PARTS = "h1, h2, h3, h4, h5, h6, p, li, pre, tr";

/** The one at the start of the view: which of the row's, how far below the start it begins, and how high it is. */
export interface Part {
  readonly nth: number;
  readonly top: number;
  readonly height: number;
}

type Box = { readonly top: number; readonly bottom: number };

/** Of the innermost box that lies over the start of the view, or else the first one after it. */
export function partOver(boxes: Iterable<Box>, start: number): Part | undefined {
  let found: Part | undefined;
  let nth = -1;
  for (const { top, bottom } of boxes) {
    nth++;
    if (bottom <= start || (found && top > start)) {
      if (found && top > start) break;
      continue;
    }
    found = { nth, top: top - start, height: bottom - top };
    if (top > start) break;
  }
  return found;
}

function* boxesOf(parts: Iterable<Element>): Iterable<Box> {
  for (const part of parts) yield part.getBoundingClientRect();
}

export const partAt = (row: Element, area: Element): Part | undefined =>
  partOver(boxesOf(row.querySelectorAll(PARTS)), area.getBoundingClientRect().top + area.clientTop);

/** The same part once the row has grown. */
export function partNow(row: Element, area: Element, nth: number): Part | undefined {
  const box = row.querySelectorAll(PARTS)[nth]?.getBoundingClientRect();
  return box && { nth, top: box.top - area.getBoundingClientRect().top - area.clientTop, height: box.height };
}

/** How far below the start of the view a part of another height begins, with as much of it above that as before. */
export const topNow = ({ top, height }: Part, heightNow: number): number =>
  top < 0 && height > 0 ? (top * heightNow) / height : top;

/** Where the row begins from the start of the view once that part is where it was. */
export function rowTop(row: HTMLElement, part: Part): number | undefined {
  const el = row.querySelectorAll(PARTS)[part.nth];
  if (!el) return undefined;
  const [outer, inner] = [row.getBoundingClientRect(), el.getBoundingClientRect()];
  // An animation may scale the page.
  const scale = outer.height > 0 ? row.offsetHeight / outer.height : 1;
  return topNow(part, inner.height * scale) - (inner.top - outer.top) * scale;
}
