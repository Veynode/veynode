import { useSetAtom } from "jotai"
import { useEffect, useRef, useState } from "react"

import { BASE, KEPT_AS } from "../data/hosted"
import { useNode } from "../data/node"
import { hasAll } from "./later"
import { Logo } from "./Logo"
import { savedAtom, savedKey } from "./use-saved"

/**
 * The app's script, as the document names it. The name is another one with every build, which that of the packages beside
 * it is not (vite.config.ts).
 */
const SCRIPT = 'link[rel="modulepreload"][href*="/index-"]'

/** The script that last started here, which the browser therefore has. */
const scriptAtom = savedAtom("script", (saved) => (typeof saved === "string" ? saved : ""))

/** So long there is no logo when the browser should have the script. It may have thrown it away. */
const GRACE_MS = 1000

/** The logo's size. */
export const SPLASH_LOGO = 116

/**
 * Runs in the head, before anything is drawn: whether the browser has the script, and the logo is not needed. An app on
 * an iPhone's home screen starts with a picture of the logo (launch-image.tsx), which goes on here. One more window of
 * `vn desktop` never has it, however long it takes: the app has started already, in the other one.
 *
 * Installed, it starts at `BASE`. At any other address it was brought to a page, by a notification above all, and that is
 * there at once, without the circle (`isPlain`). iOS loads the app anew for each of those, also while it is open: then
 * there was no picture, and the logo is not needed either (`started`, which is gone once the app is).
 */
export const readScript = `try{const root=document.documentElement
if((navigator.standalone||matchMedia("(display-mode: standalone)").matches)&&location.pathname!=="${BASE}")root.dataset.isPlain=""
const started=sessionStorage.getItem("${KEPT_AS}started")
sessionStorage.setItem("${KEPT_AS}started","yes")
if(window.veynode?.isAnother)root.dataset.hasScript=""
else if((!navigator.standalone||started)&&JSON.parse(localStorage.getItem("${savedKey("script")}"))===document.querySelector('${SCRIPT}').href){
root.dataset.hasScript=""
setTimeout(()=>delete root.dataset.hasScript,${GRACE_MS})}}catch{}`

/**
 * So long it waits for what the page shows, once the app has started. Then the page says itself what it waits for.
 * `answer`: for a computer, which may be off. `code`: once that has answered, for the rest of the code, which does come:
 * so all of the page is there at once. `bare`: without the logo, only so long that no bars flash up.
 */
const WAIT_MS = { answer: 1500, code: 3000, bare: 200 }

/**
 * The logo, which the build writes into every document: it is there until the app has started and the page has what it
 * shows, and then makes way for it (app.css). When the browser has the script already, or another window is open, the
 * page is there without it.
 * `started`: the page is drawn below it. `onGone`: nothing of it is seen any more.
 */
export function Splash({ started, onGone }: { started: boolean; onGone: () => void }) {
  const hasAnswer = useNode().status !== "connecting"
  const setScript = useSetAtom(scriptAtom)
  const [hasLogo, setHasLogo] = useState(true)
  const [isLate, setLate] = useState(false)
  const [leaves, setLeaves] = useState(false)
  const startedAt = useRef(0)
  useEffect(() => {
    if (!started) return
    startedAt.current = performance.now()
    setHasLogo(!("hasScript" in document.documentElement.dataset))
    setScript(document.querySelector<HTMLLinkElement>(SCRIPT)?.href ?? "")
  }, [started, setScript])
  useEffect(() => {
    if (!started) return
    const most = hasLogo ? (hasAnswer ? WAIT_MS.code : WAIT_MS.answer) : WAIT_MS.bare
    const late = setTimeout(() => setLate(true), startedAt.current + most - performance.now())
    return () => clearTimeout(late)
  }, [started, hasLogo, hasAnswer])
  useEffect(() => {
    if (!started || (!hasAnswer && !isLate)) return
    let after = 0
    let frame = requestAnimationFrame(function look() {
      if (!isLate && !hasAll()) frame = requestAnimationFrame(look)
      else if (!hasLogo || "isPlain" in document.documentElement.dataset) onGone()
      // Once that is drawn too: it takes long the first time, and would hold up what moves.
      else after = window.setTimeout(() => setLeaves(true))
    })
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(after)
    }
  }, [started, hasAnswer, hasLogo, isLate, onGone])
  return (
    <div
      data-slot="splash"
      data-leaves={leaves || undefined}
      onAnimationEnd={(e) => void (e.target === e.currentTarget && onGone())}
    >
      {hasLogo && <Logo size={SPLASH_LOGO} />}
    </div>
  )
}
