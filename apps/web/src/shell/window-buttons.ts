import { isIpad } from "./install"

type Browser = Pick<Navigator, "userAgent" | "maxTouchPoints"> & { standalone?: boolean }
type Size = { width: number; height: number }

/**
 * Whether iPadOS has its three buttons over the corner of the page. Since iPadOS 26 it lays them over each app on the
 * Home Screen that is in a window, and has no word of them for the page. In a tab they are in Safari's own bar.
 */
export const hasWindowButtons = (browser: Browser, window: Size, screen: Size): boolean =>
  browser.standalone === true &&
  isIpad(browser) &&
  Number(/\bVersion\/(\d+)/.exec(browser.userAgent)?.[1] ?? 0) >= 26 &&
  // The longer side with the longer one: as it is turned, the one is told before the other.
  (Math.max(window.width, window.height) < Math.max(screen.width, screen.height) ||
    Math.min(window.width, window.height) < Math.min(screen.width, screen.height))

/** Says so on `<html>`, for app.css, as long as the page is there. */
export function followWindowButtons(): void {
  const say = () =>
    document.documentElement.toggleAttribute(
      "data-window-buttons",
      hasWindowButtons(
        navigator,
        { width: outerWidth, height: outerHeight },
        { width: screen.availWidth, height: screen.availHeight },
      ),
    )
  say()
  addEventListener("resize", say)
}
