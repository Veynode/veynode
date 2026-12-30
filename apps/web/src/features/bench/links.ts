import { isLocalAddress, serverOfKey } from "@veynode/protocol"
import { useSetAtom } from "jotai"
import type { MouseEvent } from "react"

import { usePlace, usePlaceAt } from "../../data/node"
import { isPlaceHeld, type Place } from "../../data/nodes"
import { isIosApp } from "../../shell/install"
import { type AskedLink, askedLinkAtom } from "./asked-link"
import { useOpenTab } from "./use-tabs"

/** Safari's own address for one with https, and nothing for any other: Safari calls those invalid. */
export const inSafari = (url: string): string | undefined => (/^https:\/\//i.test(url) ? `x-safari-${url}` : undefined)

export const outsideName = (url: string): string =>
  isIosApp() && inSafari(url) ? "Open in Safari" : "Open in my browser"

/** An app on the home screen of iOS would show the page in a sheet over itself, so there Safari is asked for by name. */
export function openOutside(url: string): void {
  const open = () => void window.open(url, "_blank", "noopener,noreferrer")
  const safari = isIosApp() ? inSafari(url) : undefined
  if (!safari) return open()
  // Apple documents that address nowhere: where nothing comes of it, the sheet does.
  const left = new AbortController()
  const { signal } = left
  const timer = setTimeout(() => {
    left.abort()
    open()
  }, 1500)
  const leave = () => {
    clearTimeout(timer)
    left.abort()
  }
  document.addEventListener("visibilitychange", leave, { signal })
  addEventListener("pagehide", leave, { signal })
  // iOS may ask first whether to open Safari.
  addEventListener("blur", leave, { signal })
  // oxlint-disable-next-line no-restricted-globals -- It leads out of the app, to no page of it.
  location.href = safari
}

/** Without what everybody knows: a browser shows an address so too. */
export const shortAddress = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/^([^/?#]+)\/$/, "$1")

/** Whether a page to sign in on sends the person on to an address that only the computer has which asked for it. */
export const leadsToLocal = (url: string): boolean =>
  URL.canParse(url) && [...new URL(url).searchParams.values()].some((one) => isLocalAddress(one) || leadsToLocal(one))

/** Where a link of a session, or of an App in it, can be opened. */
export function useWaysOut({ sessionId, url, server }: AskedLink) {
  const place = usePlace(sessionId)
  const of = server === undefined ? undefined : serverOfKey(server).of
  return waysOutOf(url, place, of !== undefined, usePlaceAt(of))
}

/**
 * `its`: the other computer that the App is on, if it `isElsewhere`. Its `localhost` is that one, whose page then goes
 * into its own Global, with the id `there`. Without a way there `why` says so.
 */
export function waysOutOf(
  url: string,
  place: Place,
  isElsewhere: boolean,
  its: Place | undefined,
): { inside: boolean; outside: boolean; there?: { name: string; global: string }; why?: string } {
  if (!isElsewhere || !isLocalAddress(url)) return waysOut(place.view.webEngines !== undefined, place.isHere, url)
  const outside = its?.isHere === true
  const global = its?.view.global?.session.id
  const isReady = its !== undefined && isPlaceHeld(its)
  if (isReady && its.view.webEngines && global !== undefined)
    return { inside: false, outside, there: { name: its.name, global } }
  const name = its?.name ?? "another computer"
  if (outside) return { inside: false, outside }
  const why = isReady ? "has nothing that shows web pages" : "is not connected now"
  return { inside: false, outside, why: `This address is on ${name}, which ${why}.` }
}

const waysOut = (hasWeb: boolean, isHere: boolean, url = "") => ({
  /** Not before its computer has said what shows web pages there. */
  inside: hasWeb,
  /** On another device `localhost` is that device. */
  outside: isHere || !isLocalAddress(url),
})

/**
 * For `onClick` around what belongs to a session: a link to a website opens where the person says. What has only one
 * place to go goes there at once, and with a key held down it is the browser's, as anywhere.
 */
export function useLinks(sessionId: string) {
  const openLink = useOpenLink(sessionId)
  return (event: MouseEvent) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[target=_blank]")
    if (!link || !/^https?:/.test(link.href)) return
    // A long link takes several lines. With the keyboard none of them was pressed.
    const { clientX: x, clientY: y } = event
    const line = [...link.getClientRects()].find((one) => y >= one.top && y <= one.bottom && x >= one.left)
    const at = line ? new DOMRect(x, line.top, 0, line.height) : link.getBoundingClientRect()
    if (openLink(link.href, at)) event.preventDefault()
  }
}

/** Opens an address where the person says. `at`: the line it is in. False: only their own browser can. */
export function useOpenLink(sessionId: string) {
  const { isHere, view } = usePlace(sessionId)
  const open = useOpenTab(sessionId)
  const ask = useSetAtom(askedLinkAtom)
  return (url: string, at: DOMRect): boolean => {
    const { inside, outside } = waysOut(view.webEngines !== undefined, isHere, url)
    if (inside && outside) ask({ sessionId, url, at })
    else if (inside) open({ kind: "web", url })
    return inside
  }
}
