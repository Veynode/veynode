import { type BrowserInfo, onIos } from "@veynode/keyboard/window";

/**
 * Whether the browser itself turns a drag from the screen's edge into Back and moves the page along with
 * the finger: a browser tab on iOS does. With nothing to go back to it leaves the drag alone. `entries` is
 * `history.length`. An app on the home screen has that swipe too, but only where no `touchmove` is prevented, as the
 * stack does with a swipe of its own: see also `holdFirstEntry`.
 *
 * On Android the drag belongs to the system, in a tab and in an installed app. It lets the page have the first
 * moves and then takes the finger away: a page that followed it would spring back, and only then leave.
 */
export function browserSwipesBack(nav: BrowserInfo, entries: number): boolean {
  if (/Android/.test(nav.userAgent)) return true;
  return onIos(nav) && !nav.standalone && entries > 1;
}

/**
 * Whether a drag to the right goes back from anywhere on a page, and not only from the edge: so it does in iOS's own
 * apps since iOS 26, and so in one on the home screen. In a tab the swipe is Safari's.
 */
export const swipesFromAnywhere = (nav: BrowserInfo): boolean => onIos(nav) && nav.standalone === true;
