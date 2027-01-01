import type { WebPointer, WebSight } from "@veynode/protocol"
import { useEffect, useEffectEvent, useRef, useState } from "react"

import type { Place } from "../../../data/nodes"
import { LastPictures } from "../../../shell/last-pictures"
import { TabIcon } from "../look"
import { AgentPointer } from "../web/AgentPointer"
import { cropOf, topFor } from "./crop"
import { type Eye, eyeOn, peekPage, peekScreen } from "./peek"
import { useSize } from "./use-size"
import type { WatchedTab } from "./watched"

const lasts = new LastPictures(12)
/** What of the page those pictures are, and which part of it was seen. */
const views = new Map<string, View>()
type View = { sight: WebSight; top: number }
/** It is asked for anew, sharper, each time its place has grown by so much, in px. */
const STEP = 160
const SETTLE_MS = 300
/** A page is as sharp as this at most: it is only looked at, and who wants to read it opens its tab. */
const MOST_DENSITY = 1.5
const MOST_PIXELS = 960

/**
 * A page or a screen that the agent uses: live while `isLive`, and as it was last after that. Only to be looked at: it
 * fills what it is in.
 */
export function LivePicture({
  sessionId,
  tab,
  place,
  isLive,
  onSize,
  onPicture,
}: {
  sessionId: string
  tab: WatchedTab
  place: Place
  isLive: boolean
  /** How large the page or the screen is, once it is known. */
  onSize?: ((size: WebSight) => void) | undefined
  /** One is drawn. */
  onPicture?: (() => void) | undefined
}) {
  /** Its last picture and the part of it that was seen go by this. */
  const id = `${sessionId} ${tab.id}`
  const box = useRef<HTMLSpanElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const eye = useRef<Eye>(undefined)
  const [before] = useState(() => lasts.of(id, ""))
  const [isShown, setShown] = useState(false)
  const [view, setView] = useState(() => views.get(id))
  const [hand] = useState((): { onPointer: ((pointer: WebPointer) => void) | undefined } => ({ onPointer: undefined }))
  const room = useSize(box)
  const tell = useEffectEvent((size: WebSight) => onSize?.(size))
  const drew = useEffectEvent(() => {
    setShown(true)
    onPicture?.()
  })
  const sight = view?.sight
  useEffect(() => {
    if (sight) tell(sight)
  }, [sight])
  useEffect(() => {
    // A page says how large it is by its sight: a picture of it may be of a part only.
    const now = eyeOn(
      canvas.current!,
      () => drew(),
      (size) => tab.kind !== "web" && tell(size),
    )
    eye.current = now
    return () => {
      eye.current = undefined
      // It is read at once, and only made into a file later.
      void lasts.keep(id, "", now.player.copy())
      now.player.close()
    }
  }, [id, tab.kind])

  // The picture of a page comes as large as it is shown, but that of a screen is as large as the screen.
  const width = tab.kind === "web" ? undefined : room?.width
  useEffect(() => {
    if (width !== undefined) eye.current?.player.fit(width)
  }, [id, width])

  const { node } = place
  const wanted = Math.ceil((room?.width ?? 0) / STEP) * STEP
  // Each one is a video of its own: not while it is being pulled larger.
  const [drawn, setDrawn] = useState(0)
  useEffect(() => {
    const timer = setTimeout(() => setDrawn(wanted), drawn ? SETTLE_MS : 0)
    return () => clearTimeout(timer)
  }, [wanted, drawn])
  const { kind, id: tabId } = tab
  // A screen comes in one size: its stream need not begin again for another place.
  const size = kind === "web" ? drawn : 0
  const isOnline = place.view.status === "online"
  useEffect(() => {
    const now = eye.current
    if (!isLive || !isOnline || !now) return
    if (kind !== "web") return peekScreen(node.desktop, now, sessionId)
    // Its place is not measured yet.
    if (!size) return
    const width = Math.ceil(Math.min(size * Math.min(devicePixelRatio, MOST_DENSITY), MOST_PIXELS))
    const see = (view: View) => {
      views.set(id, view)
      setView(view)
    }
    // Of a page higher than its place only a part is seen, as sharp as one that fits.
    return peekPage(node.web, { sessionId, id: tabId }, { width, height: width * 2 }, now, {
      sight: (sight) => see({ sight, top: views.get(id)?.top ?? 0 }),
      pointer: (pointer) => {
        hand.onPointer?.(pointer)
        const view = views.get(id)
        const { clientWidth, clientHeight } = box.current!
        if (!view || !clientWidth) return
        const { seen } = cropOf(view.sight, { width: clientWidth, height: clientHeight })
        const top = topFor(pointer.y, view.top, view.sight.height, seen)
        if (top !== view.top) see({ ...view, top })
      },
    })
  }, [isLive, isOnline, node, kind, tabId, sessionId, hand, id, size])

  const crop = view && room && cropOf(view.sight, room)
  return (
    <>
      {!isShown && !before && (
        <span className="absolute inset-0 grid place-items-center opacity-50">
          <TabIcon sessionId={sessionId} tab={tab} size={40} />
        </span>
      )}
      <span ref={box} className="absolute inset-0">
        <span
          className={crop ? "absolute left-1/2 -translate-x-1/2 transition-[top] duration-300" : "absolute inset-0"}
          style={
            crop && {
              width: view.sight.width * crop.scale,
              height: view.sight.height * crop.scale,
              top:
                crop.seen < view.sight.height
                  ? -Math.min(view.top, view.sight.height - crop.seen) * crop.scale
                  : (room.height - view.sight.height * crop.scale) / 2,
            }
          }
        >
          {!isShown && before && <img src={before} alt="" className="absolute inset-0 size-full object-contain" />}
          <canvas ref={canvas} className={`absolute inset-0 size-full object-contain ${isShown ? "" : "opacity-0"}`} />
          {crop && <AgentPointer page={hand} drawn={{ ...view.sight, scale: crop.scale }} isInWindow />}
        </span>
      </span>
    </>
  )
}
