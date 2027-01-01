/** Everything that decides where a line of a textarea breaks and how tall it is. */
const SET_TYPE = [
  "box-sizing",
  "padding",
  "border-width",
  // Not `font`: it is empty once there is something it cannot say, such as `font-variant-ligatures`.
  "font-family",
  "font-size",
  "font-style",
  "font-weight",
  "font-stretch",
  "font-kerning",
  "font-variant-ligatures",
  "font-feature-settings",
  "font-variation-settings",
  "letter-spacing",
  "word-spacing",
  "line-height",
  "text-align",
  "text-indent",
  "text-transform",
  "tab-size",
  "direction",
  "word-break",
  "line-break",
  "overflow-wrap",
];

/**
 * How high the text is up to a place in it: `data-caret-after="<place> <px>"`, from whoever knows that, such as an editor
 * of its lines. Of a long text only the rest is set then. The place begins a line, and nothing before it has changed.
 */
function knownUpTo(field: HTMLTextAreaElement, at: number): { from: number; px: number } {
  const [from = 0, px = 0] = field.dataset.caretAfter?.split(" ").map(Number) ?? [];
  return from <= at ? { from, px } : { from: 0, px: 0 };
}

/** A textarea does not tell where a caret at `at` is, so its text is set once more in a box that does. From that box's edges. */
function caretIn(field: HTMLTextAreaElement, at: number): { top: number; height: number; left: number } {
  const copy = document.createElement("div");
  const style = getComputedStyle(field);
  for (const name of SET_TYPE) copy.style.setProperty(name, style.getPropertyValue(name));
  copy.style.cssText += `;position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;border-style:solid;white-space:pre-wrap;width:${field.offsetWidth}px`;
  const caret = document.createElement("span");
  const { from, px } = knownUpTo(field, at);
  // With the rest of its word, which can be what does not fit on the line before.
  caret.textContent = /^\S+/.exec(field.value.slice(at))?.[0] ?? "\u200b";
  copy.append(field.value.slice(from, at), caret);
  document.body.append(copy);
  const mark = caret.getClientRects()[0] ?? caret.getBoundingClientRect();
  const start = copy.getBoundingClientRect();
  copy.remove();
  return { top: mark.top - start.top + px, height: mark.height, left: mark.left - start.left };
}

const endOf = (field: HTMLTextAreaElement, atStart: boolean): number =>
  atStart ? field.selectionStart : field.selectionEnd;

/** Scrolls a textarea as far as it takes to show the line of its caret: one that is made lower keeps its first lines. */
export function scrollToCaret(field: HTMLElement, atStart = false): void {
  if (!(field instanceof HTMLTextAreaElement) || field.scrollHeight <= field.clientHeight) return;
  const { top, height } = caretIn(field, endOf(field, atStart));
  const { paddingTop, paddingBottom } = getComputedStyle(field);
  const last = top - (parseFloat(paddingTop) || 0);
  const first = top + height + (parseFloat(paddingBottom) || 0) - field.clientHeight;
  field.scrollTop = Math.min(Math.max(field.scrollTop, first), last);
}

/**
 * The line the caret is on, on screen, and how far along it (`left`): the part of a field too tall to show whole that has to show.
 * `atStart`: of a selection in a textarea, the line it starts on instead of the one it ends on.
 */
export function caretLine(
  field: HTMLElement,
  atStart = false,
): { readonly top: number; readonly bottom: number; readonly left: number } | undefined {
  const box = field.getBoundingClientRect();
  const within = (top: number, height: number, left: number): { top: number; bottom: number; left: number } => {
    const at = Math.min(Math.max(top, box.top), Math.max(box.top, box.bottom - height));
    return { top: at, bottom: at + height, left };
  };

  if (field instanceof HTMLTextAreaElement) {
    const { top, height, left } = caretIn(field, endOf(field, atStart));
    return within(box.top + top - field.scrollTop, height, box.left + left);
  }

  const selection = document.getSelection();
  if (!selection?.focusNode || !field.contains(selection.focusNode)) return undefined;
  const range = document.createRange();
  range.setStart(selection.focusNode, selection.focusOffset);
  let line = range.getClientRects()[0];
  if (!line) {
    // An empty line has no text to measure: take the element that is the line.
    const node = selection.focusNode;
    const at = node instanceof Element ? (node.childNodes[selection.focusOffset] ?? node) : node.parentElement;
    line = at instanceof Element && at !== field ? at.getBoundingClientRect() : undefined;
  }
  return line && within(line.top, line.height, line.left);
}

/** Where iOS puts the caret for a tap at `at`: at the start of a word for its first letter, else at its end (measured). */
export function snapToWord(text: string, at: number): number {
  const from = text.lastIndexOf("\n", at - 1) + 1;
  const end = text.indexOf("\n", at);
  const line = text.slice(from, end < 0 ? undefined : end);
  const word = new Intl.Segmenter(undefined, { granularity: "word" }).segment(line).containing(at - from);
  if (!word?.isWordLike || from + word.index === at) return at;
  return from + word.index + (at - from - word.index < 2 ? 0 : word.segment.length);
}

/** Where a tap puts the caret in a field with text. `undefined`: only iOS can tell, or put it there. */
export function caretForTap(field: HTMLInputElement | HTMLTextAreaElement, x: number, y: number): number | undefined {
  // Of a password no word shows, and in a field such as one for mail only iOS moves the caret.
  if (field.selectionStart === null || field.type === "password") return undefined;
  const { value } = field;
  const isArea = field instanceof HTMLTextAreaElement;
  const inField = isArea ? y - field.getBoundingClientRect().top + field.scrollTop : 0;
  const lineTop = (at: number): number => {
    const { top, height } = caretIn(field as HTMLTextAreaElement, at);
    return top - Math.max(0, (parseFloat(getComputedStyle(field).lineHeight) || 0) - height) / 2;
  };
  // On an empty last line, and below it, Safari tells of a place near the start.
  if (isArea && value.endsWith("\n") && inField >= lineTop(value.length)) return value.length;
  const told = document.caretPositionFromPoint?.(x, y);
  if (told?.offsetNode !== field) return undefined;
  const at = snapToWord(value, told.offset);
  // After the end of a line that wraps: put there by the page, the caret would show at the start of the next.
  return isArea && inField < lineTop(at) ? undefined : at;
}
