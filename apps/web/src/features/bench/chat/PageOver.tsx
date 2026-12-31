import type { WebPointer } from "@veynode/protocol"
import { useAtomValue } from "jotai"
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"

import { AgentPointer } from "../web/AgentPointer"
import { drawHere, drawnNow, lastSizeOf, overAtom } from "../web/here"
import type { LivePage } from "../web/page"
import { sizesAtom } from "../web/sizes"
import { cropOf, topFor } from "./crop"
import { useSize } from "./use-size"

const USUAL = { width: 1280, height: 800 }
/** So many frames it has to stand still until nobody looks after it any more. */
const STILL = 12
/** What has moved it unseen, such as the sidebar, is noticed after this. */
const LOOKS_MS = 500

/**
 * A page that this window has itself, in the small window over the talk: the page, and no picture of it. Its webview can
 * have no other parent, or it would load anew, so it is kept over this box, wherever that goes. The page keeps its size.
 */
export function PageOver({
  tabId,
  page,
  onSize,
}: {
  tabId: string
  page: LivePage
  /** How large the page is. */
  onSize: (size: { width: number; height: number }) => void
}) {
  const box = useRef<HTMLSpanElement>(null)
  const room = useSize(box)
  const over = useAtomValue(overAtom)[tabId]
  const chosen = useAtomValue(sizesAtom)[tabId]
  const { width, height } = chosen ?? lastSizeOf(tabId) ?? USUAL
  const [seenFrom, setSeenFrom] = useState(0)
  const tell = useEffectEvent(onSize)
  useLayoutEffect(() => tell({ width, height }), [width, height])
  const crop = room && cropOf({ width, height }, room)
  const left = crop ? Math.max(0, (room.width - width * crop.scale) / 2) : 0
  const top = !crop
    ? 0
    : crop.seen < height
      ? -Math.min(seenFrom, height - crop.seen) * crop.scale
      : (room.height - height * crop.scale) / 2

  useLayoutEffect(() => {
    if (!room || !crop) return
    const corners = { left: false, right: false }
    const size = { width: room.width, height: room.height }
    const drawn = { width, height, scale: crop.scale, corners, isTouched: false, floats: { room: size, left, top } }
    return drawHere(tabId, drawn)
  }, [tabId, width, height, crop?.scale, room?.width, room?.height, left, top])

  useLayoutEffect(() => {
    const at = box.current!
    const floating = at.closest<HTMLElement>("[data-float]")!
    const fading = at.closest<HTMLElement>("[data-float-look]")!
    let frame = 0
    let still = 0
    let was = ""
    const follow = () => {
      frame = 0
      const webview = document.getElementById(tabId)?.parentElement
      // In its tab by now, or not there yet.
      if (webview && drawnNow(tabId)?.floats) {
        const { left, top, width } = at.getBoundingClientRect()
        const { opacity } = getComputedStyle(fading)
        const now = `translate(${left}px, ${top}px) scale(${at.offsetWidth ? width / at.offsetWidth : 1})`
        still = now + opacity === was ? still + 1 : 0
        was = now + opacity
        webview.style.setProperty("--at", now)
        webview.style.setProperty("--fade", opacity)
      } else still++
      if (still < STILL) frame = requestAnimationFrame(follow)
    }
    const begin = () => {
      still = 0
      frame ||= requestAnimationFrame(follow)
    }
    const moves = ["pointerdown", "pointermove", "pointerup", "pointercancel"] as const
    for (const type of moves) floating.addEventListener(type, begin)
    window.addEventListener("resize", begin)
    const sizes = new ResizeObserver(begin)
    sizes.observe(at)
    // One look, and it goes on only if something has moved.
    const looks = setInterval(() => (frame ||= requestAnimationFrame(follow)), LOOKS_MS)
    follow()
    return () => {
      cancelAnimationFrame(frame)
      clearInterval(looks)
      sizes.disconnect()
      window.removeEventListener("resize", begin)
      for (const type of moves) floating.removeEventListener(type, begin)
    }
  }, [tabId])

  // Its own `onPointer` is that of the pointer that is drawn: this one hears it first.
  const [hand] = useState((): { onPointer: ((pointer: WebPointer) => void) | undefined } => ({ onPointer: undefined }))
  const point = useEffectEvent((pointer: WebPointer) => {
    hand.onPointer?.(pointer)
    if (crop) setSeenFrom((before) => topFor(pointer.y, before, height, crop.seen))
  })
  useEffect(() => {
    const hear = (pointer: WebPointer) => point(pointer)
    page.onPointer = hear
    return () => {
      // The tab has it by now.
      if (page.onPointer === hear) page.onPointer = undefined
    }
  }, [page])

  return (
    <span ref={box} className="absolute inset-0">
      {over &&
        crop &&
        createPortal(
          <div className="absolute" style={{ left, top, width: width * crop.scale, height: height * crop.scale }}>
            <AgentPointer page={hand} drawn={{ width, height, scale: crop.scale }} isInWindow />
          </div>,
          over,
        )}
    </span>
  )
}
