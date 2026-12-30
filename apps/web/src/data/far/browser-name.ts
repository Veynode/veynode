import { onAndroid } from "@veynode/keyboard/window"

/** In this order: most of them also name those after them. */
const BROWSERS: [name: string, is: RegExp][] = [
  ["Edge", /\bEdg(e|A|iOS)?\//],
  ["Opera", /\bOPR\//],
  ["Samsung Internet", /\bSamsungBrowser\//],
  ["Firefox", /\b(Firefox|FxiOS)\//],
  ["Chrome", /\b(Chrome|CriOS)\//],
  // From an iPhone's home screen it does not say its name.
  ["Safari", /\bSafari\/|\biP(hone|ad);/],
]
const SYSTEMS: [name: string, is: RegExp][] = [
  ["iPhone", /\biPhone;/],
  ["iPad", /\biPad;/],
  ["Android", /\bAndroid\b/],
  ["Mac", /\bMacintosh;/],
  ["Windows", /\bWindows\b/],
  ["ChromeOS", /\bCrOS\b/],
  ["Linux", /\bLinux\b/],
]

/** What the account and the computers call this browser, such as "Safari on iPhone". */
export function browserName(browser: { userAgent: string; maxTouchPoints: number; platform: string }): string {
  const { userAgent, maxTouchPoints } = browser
  const named = (names: typeof BROWSERS) => names.find(([, is]) => is.test(userAgent))?.[0]
  const system = named(SYSTEMS)
  // An iPad says that it is a Mac, and no Mac has a touch screen.
  const isIpad = system === "Mac" && maxTouchPoints > 1
  const on = isIpad ? "iPad" : onAndroid(browser) ? "Android" : system
  return [named(BROWSERS) ?? "Browser", ...(on ? [on] : [])].join(" on ")
}
