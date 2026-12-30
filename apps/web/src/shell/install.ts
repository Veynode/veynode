import { onAndroid } from "@veynode/keyboard/window"
import { atom, getDefaultStore } from "jotai"

import { HOSTED, MOVED_TO } from "../data/hosted"
import { windowBridge } from "../data/web"
import { orElse, savedAtom } from "./use-saved"

/** What Chromium has for a page that can be installed, and no other browser. */
type InstallOffer = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> }

/** The browser's own question, as long as it can be asked: once. */
export const installOffer = atom<InstallOffer | undefined>(undefined)

/** The person has seen how it goes, or has put the card away. */
export const installOffered = savedAtom("install-offered", orElse<boolean>(false))

/** Asks the browser's own question, and says whether the person took it. To be called in the press itself, else Chromium refuses. */
export const askToInstall = atom(null, async (get, set): Promise<boolean> => {
  const offer = get(installOffer)
  // It can be asked once. After a no, the steps are there.
  set(installOffer, undefined)
  return (await offer?.prompt())?.outcome === "accepted"
})

/** To be called with the first script: the browser says it only once, and does not wait for whoever hears it. */
export function hearInstallOffer(): void {
  const store = getDefaultStore()
  addEventListener("beforeinstallprompt", (event) => {
    // Else Chrome on Android lays a bar of its own over the foot of the page.
    event.preventDefault()
    store.set(installOffer, event as InstallOffer)
  })
  addEventListener("appinstalled", () => store.set(installOffer, undefined))
}

export type InstallWay = "ios" | "android" | "mac-safari" | "desktop"

type Browser = Pick<Navigator, "userAgent" | "maxTouchPoints">

/** An iPad says that it is a Mac, and no Mac has a touch screen. */
export const isIos = ({ userAgent, maxTouchPoints }: Browser): boolean =>
  /iPhone|iPad/.test(userAgent) || (/Mac/.test(userAgent) && maxTouchPoints > 1)

/** Its Safari has the Share button in the bar, and its apps can be in windows. */
export const isIpad = (browser: Browser): boolean => isIos(browser) && !/iPhone/.test(browser.userAgent)

/** This is the app on the home screen of an iPhone or iPad, and not a tab. */
export const isIosApp = (): boolean => isIos(navigator) && (navigator as { standalone?: boolean }).standalone === true

/** How this browser makes an app of a page, if it does and that app would work. */
export function wayOf(browser: Browser & { platform: string }, isHosted: boolean): InstallWay | undefined {
  const { userAgent } = browser
  // Apple gives the app a storage of its own. On a gateway's page the person signs in there again, but a computer's own
  // page has a key from its address, which the app would not get.
  if (isIos(browser)) return isHosted ? "ios" : undefined
  if (/\bChrome\//.test(userAgent)) return onAndroid(browser) ? "android" : "desktop"
  return isHosted && /\bMacintosh;.*\bSafari\//.test(userAgent) ? "mac-safari" : undefined
}

/** Whether the page is an app of its own, on the Home Screen or in a window. */
export const isInstalled = () =>
  (navigator as { standalone?: boolean }).standalone === true || matchMedia("(display-mode: standalone)").matches

/** The page is an app, on a home screen or in a window of its own, and not a tab. */
export const isApp = (): boolean => windowBridge() !== undefined || isInstalled()

/** The same for the browser this is. Nothing where the page is an app already, or where Veynode is not any more. */
export const installWay = (): InstallWay | undefined =>
  isApp() || MOVED_TO || !isSecureContext ? undefined : wayOf(navigator, HOSTED)
