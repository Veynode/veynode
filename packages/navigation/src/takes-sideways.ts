/**
 * Whether what is touched may want a sideways drag for itself: it scrolls that way, or says so with `touch-action`.
 * Looked at up to `end`. `also`: what else has a use of its own for the finger there.
 */
export function takesSideways(target: Element, end: Element | undefined, also: string): boolean {
  if (target.closest(`input, [role="slider"], ${also}`)) return true;
  for (let el: Element | null = target; el && el !== end; el = el.parentElement) {
    const { touchAction, overflowX } = getComputedStyle(el);
    if (touchAction && touchAction !== "auto" && touchAction !== "manipulation") return true;
    if (el.scrollWidth > el.clientWidth + 1 && (overflowX === "auto" || overflowX === "scroll")) return true;
  }
  return false;
}
