import { BASE, HOSTED, KEPT_AS } from "../data/hosted"
import { note, noteAll } from "../data/far/connection-log"
import { wouldLoseDrafts } from "../data/file-drafts"
import { wouldLoseUnsent } from "../data/kept-unsent"
import { pageIsOld, setPageOld } from "../data/new-page"
import { node, nodes } from "../data/node"
import { tooOld } from "../data/nodes"
import { pageHasWork } from "../data/page-work"
import { sockets } from "../data/stuck"
import { isApp } from "../shell/install"
import { theRest } from "../shell/later"

/** An app on a phone is not loaded for days, only looked at again: so often it asks then whether there is a new build. */
const LOOK_MS = 60_000
/** A page whose sockets get nowhere is loaded again by itself no sooner than this after the last time. */
const AGAIN_MS = 10 * 60_000
/** A newer build that is here so soon after the person opened the app or came back takes its place at once. */
const JUST_MS = 5000
const AGAIN = `${KEPT_AS}loaded-again`

/** What a page has that would not be there after it is loaded again. */
const wouldLose = () =>
  wouldLoseUnsent() ||
  wouldLoseDrafts() ||
  pageHasWork() ||
  // An MCP App that was used, also one out of sight, a dialog, which may have words in it, and who is about to sign in.
  document.querySelector("iframe:not([data-unused]), webview, [role=dialog], [role=alertdialog], [data-unfinished]") !==
    null

/** Not under the fingers of somebody who writes, as in a field of Settings. */
const isWriting = () => document.activeElement?.matches("input, textarea, [contenteditable]") === true

/** The sockets of this page get nowhere, and those of the next one do. Whoever has something to lose, or a computer, is only offered it. */
function loadAgain(): void {
  const isAnyThere = nodes.view().places.some(({ view }) => view.status === "online")
  if (document.hidden || isAnyThere || isWriting() || wouldLose()) return note("stuck, and stays")
  try {
    if (Date.now() - Number(sessionStorage.getItem(AGAIN) ?? 0) < AGAIN_MS) return note("stuck again")
    sessionStorage.setItem(AGAIN, String(Date.now()))
  } catch {
    // Nobody could tell how often that was.
    return
  }
  note("stuck, and is loaded again")
  location.reload()
}

/**
 * A browser that is short of room may throw away all that an app keeps, with the sign-in and what was not sent. An
 * installed one may ask that it stays, and Chrome says yes or no by itself. Not in a tab: Firefox asks the person.
 */
function keepStorage(): void {
  if (!isApp()) return
  void navigator.storage
    ?.persist?.()
    .then((isKept) => isKept || note("the storage may be cleared"))
    .catch(() => {})
}

/** Keeps the app on this device (service-worker.ts), and the page at the newest build. */
export function keepApp(): void {
  void theRest.then(keepStorage)
  // In development the files are other ones after every change. Without https a browser has no service worker.
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return
  const { serviceWorker } = navigator
  let lookedAt = Date.now()
  if (HOSTED) {
    noteAll()
    sockets.onStuck(loadAgain)
  }

  const renew = () => {
    if (pageIsOld() && !wouldLose()) location.reload()
  }

  // Nobody has touched the page since they opened it or came back.
  let cameAt = performance.now()
  let isUntouched = true
  for (const type of ["pointerdown", "keydown", "wheel"])
    addEventListener(type, () => (isUntouched = false), { capture: true, passive: true })
  const hasJustCome = () => isUntouched && performance.now() - cameAt < JUST_MS && !isWriting()

  // The first worker of all takes over a page of its own build.
  let hadWorker = serviceWorker.controller !== null
  serviceWorker.addEventListener("controllerchange", () => {
    if (hadWorker) setPageOld()
    hadWorker = true
    // Else not under the person's eyes, but when they come back.
    if (document.hidden || hasJustCome() || nodes.view().places.some(({ view }) => view.status === "outdated")) renew()
  })
  const look = () => {
    lookedAt = Date.now()
    // Without a network it stays as it is.
    void serviceWorker
      .getRegistration()
      .then((registration) => registration?.update())
      .catch(() => {})
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return
    cameAt = performance.now()
    isUntouched = true
    renew()
    if (Date.now() - lookedAt >= LOOK_MS) look()
  })
  // The page is of the computer's own version, where it comes from one.
  let version: string | undefined
  node.subscribe(() => {
    const now = node.view().update?.version
    if (now === undefined || now === version) return
    if (version !== undefined) look()
    version = now
  })
  // A gateway's page comes from none, and each of the others may be updated before it.
  let wasTooOld = false
  nodes.subscribe(() => {
    const isTooOld = nodes.view().places.some(({ view }) => tooOld(view) === "page")
    if (isTooOld && !wasTooOld) {
      // The newer build may be here already.
      renew()
      look()
    }
    wasTooOld = isTooOld
  })

  // Only then: the page itself comes first, and the worker finds the files, which it keeps too, in the browser.
  void theRest.then(() => serviceWorker.register(`${BASE}sw.js`, { updateViaCache: "none" })).catch(() => {})
}
