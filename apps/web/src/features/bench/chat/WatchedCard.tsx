import { WatchedCard as Card } from "@veynode/chat"
import type { WebPointer, WebSight } from "@veynode/protocol"
import { useAtomValue, useSetAtom } from "jotai"
import { type RefObject, useEffect, useRef, useState } from "react"

import { useOfSession, usePlace, usePlaceWith } from "../../../data/node"
import type { Place } from "../../../data/nodes"
import { computerUsers } from "../../../shell/computer-use"
import { LastPictures } from "../../../shell/last-pictures"
import { tell } from "../../../shell/tell"
import { TabIcon, titleOf } from "../look"
import { useBringTab, useOpenTab } from "../use-tabs"
import { AgentPointer } from "../web/AgentPointer"
import { cropOf, topFor } from "./crop"
import { useSight } from "./use-sight"
import { type Eye, eyeOn, peekPage, peekScreen } from "./peek"
import { closeCardAtom, picturedNowAtom, useIsUsed, watchedCardsAtom, type WatchedTab } from "./watched-cards"

/** By the ids of the cards. */
const lasts = new LastPictures(12)
/** What of the page those pictures are, and which part of it was seen. */
const views = new Map<string, View>()
type View = { sight: WebSight; top: number }
/** As sharp as this, a page can be read on a phone, and a picture of it is some 100 KB. */
const MOST_PIXELS = 1280

type WatchedCardProps = { sessionId: string; id: string; isOpen: boolean }

/**
 * A page or a screen that the agent uses, in the talk: live while it does and the person sees it, and as it was last after
 * that. `isOpen`: with its picture.
 */
export function WatchedCard({ sessionId, id, isOpen }: WatchedCardProps) {
  const card = useAtomValue(watchedCardsAtom)[sessionId]?.find((one) => one.id === id)
  return card && <CardOf sessionId={sessionId} id={id} isOpen={isOpen} tab={card.tab} />
}

function CardOf({ sessionId, id, isOpen, tab: first }: WatchedCardProps & { tab: WatchedTab }) {
  const own = usePlace(sessionId)
  const other = usePlaceWith(first.kind === "screen" ? first.of : sessionId)
  const place = first.kind === "screen" ? other : own
  const there = useOfSession(sessionId, ({ state }) => state.bench.tabs.find((tab) => tab.id === first.id))
  const tab = there?.kind === first.kind ? (there as WatchedTab) : first
  const isUsed = useIsUsed(sessionId, tab.id)
  const close = useSetAtom(closeCardAtom)
  const bring = useBringTab(sessionId)
  const openTab = useOpenTab(sessionId)
  const box = useRef<HTMLDivElement>(null)
  const sees = useSight(box, id)

  const onOpen = () => {
    if (there) bring()(tab.id)
    else if (tab.kind === "web") openTab({ kind: "web", url: tab.url })
    else if (tab.kind === "desktop") openTab({ kind: "desktop" })
    else openTab({ kind: "screen", of: tab.of, name: tab.name })
  }
  const isStoppable =
    tab.kind !== "web" && place && computerUsers(place).some((one) => one.sessionId === sessionId && !one.isBlocked)
  return (
    <div ref={box}>
      <Card
        icon={<TabIcon sessionId={sessionId} tab={tab} size={20} />}
        title={tab.kind === "desktop" ? own.name : titleOf(sessionId, tab)}
        detail={isUsed ? "Live" : undefined}
        onStop={
          isStoppable
            ? () => void place.node.request("computer_use/stop", { sessionId }).then(() => {}, tell)
            : undefined
        }
        onOpen={onOpen}
        onClose={() => close(sessionId, id)}
      >
        {isOpen && place ? (
          <LivePicture sessionId={sessionId} id={id} tab={tab} place={place} isLive={isUsed && sees} />
        ) : undefined}
      </Card>
    </div>
  )
}

function LivePicture({
  sessionId,
  id,
  tab,
  place,
  isLive,
}: {
  sessionId: string
  id: string
  tab: WatchedTab
  place: Place
  isLive: boolean
}) {
  const box = useRef<HTMLSpanElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const eye = useRef<Eye>(undefined)
  const [before] = useState(() => lasts.of(id, ""))
  const [isShown, setShown] = useState(false)
  const [view, setView] = useState(() => views.get(id))
  const [hand] = useState((): { onPointer: ((pointer: WebPointer) => void) | undefined } => ({ onPointer: undefined }))
  const room = useRoom(box)
  const pictured = useSetAtom(picturedNowAtom)
  useEffect(() => {
    const now = eyeOn(canvas.current!, () => {
      setShown(true)
      pictured(id)
    })
    eye.current = now
    return () => {
      eye.current = undefined
      // It is read at once, and only made into a file later.
      void lasts.keep(id, "", now.player.copy())
      now.player.close()
    }
  }, [id, pictured])

  const { node } = place
  const { kind, id: tabId } = tab
  const isOnline = place.view.status === "online"
  useEffect(() => {
    const now = eye.current
    if (!isLive || !isOnline || !now) return
    if (kind !== "web") return peekScreen(node.desktop, now)
    const width = Math.ceil(Math.min(box.current!.clientWidth * devicePixelRatio, MOST_PIXELS)) || 1
    const see = (view: View) => {
      views.set(id, view)
      setView(view)
    }
    // Of a page higher than the card only a part is seen, as sharp as one that fits.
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
  }, [isLive, isOnline, node, kind, tabId, sessionId, hand, id])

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
          {crop && <AgentPointer page={hand} drawn={{ ...view.sight, scale: crop.scale }} />}
        </span>
      </span>
    </>
  )
}

/** How large it is drawn, in px. */
function useRoom(of: RefObject<HTMLElement | null>): { width: number; height: number } | undefined {
  const [room, setRoom] = useState<{ width: number; height: number }>()
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => {
      // A page under another one has none, and is as it was when it is back.
      if (entry && entry.contentRect.width > 0) setRoom(entry.contentRect)
    })
    watch.observe(of.current!)
    return () => watch.disconnect()
  }, [of])
  return room
}
