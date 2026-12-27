import { AppSlot } from "@veynode/chat"
import type { Timeline } from "@veynode/chat/log"
import { useMode, usePage, usePageShown } from "@veynode/navigation/react"
import {
  AnimatePresence,
  Button,
  duration,
  ease,
  motion,
  Speedometer,
  transitions,
  useReducedMotion,
} from "@veynode/ui"
import { useAtom, useAtomValue } from "jotai"
import { XIcon } from "lucide-react"
import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react"
import { flushSync } from "react-dom"

import { usePlace, usePlaceWith } from "../../../data/node"
import { computerUsers } from "../../../shell/computer-use"
import { tell } from "../../../shell/tell"
import { savedAtom } from "../../../shell/use-saved"
import { useIsVisible } from "../../../shell/use-visible"
import { TabIcon, titleOf } from "../look"
import { useBringTab } from "../use-tabs"
import { pagesHereAtom } from "../web/here"
import { showsPages, usePageView } from "../web/use-page"
import { fit, type FloatPlace, GAP, landing, readPlace, SHAPES, sizeOf, wayHome, widthOf } from "./float-place"
import { type Floated, type Leaves, useFloating } from "./floating"
import { LivePicture } from "./LivePicture"
import { PageOver } from "./PageOver"
import { type Size, useSize } from "./use-size"

const placeAtom = savedAtom("float-place", readPlace)

/** An App is drawn as large as in the talk itself, and then made smaller: so it has the room that it was made for. */
const APP = { width: 400, height: 480 }
/** A finger that trembles still presses. */
const SLOP = 6
/** How much an arrow key makes it larger, in px. */
const KEY_STEP = 40

/**
 * What the agent uses now, live in a small window over the talk: only to be looked at. A press leads to where the person
 * can use it. It can be dragged up and down either side, made larger, or pushed over the edge, where only its icon is left.
 */
export function FloatingWindow({ sessionId, timeline }: { sessionId: string; timeline: Timeline | undefined }) {
  const { what, isUsed, isAtEdge, leaves, put } = useFloating(sessionId, timeline)
  const [place, setPlace] = useAtom(placeAtom)
  const bring = useBringTab(sessionId)
  const area = useRef<HTMLDivElement>(null)
  const room = useSize(area)
  const tab = what?.tab
  const out = place.side === "left" ? "-100%" : "100%"
  return (
    // Clear of the title bar, and of the composer with the button to the end over it.
    <div
      ref={area}
      className="pointer-events-none absolute inset-x-0 top-[calc(var(--title-inset,0px)+8px)] bottom-[calc(var(--composer-inset,0px)+52px)] z-1"
    >
      <AnimatePresence initial={false} custom={leaves}>
        {tab && isAtEdge && (
          <div
            key="edge"
            className={`absolute ${place.side === "left" ? "left-0" : "right-0"}`}
            style={heightOf(place)}
          >
            <motion.button
              type="button"
              aria-label={`Show ${titleOf(sessionId, tab)}, which the agent uses`}
              className={`pointer-events-auto grid h-13 w-9 place-items-center bg-(--raised) shadow-lg ${place.side === "left" ? "rounded-r-xl" : "rounded-l-xl"}`}
              initial={{ x: out }}
              // The window is out of the way first.
              animate={{ x: 0, transition: { ...transitions.settle, delay: duration.tint } }}
              exit={{ x: out, transition: transitions.leave }}
              onClick={() => put(undefined)}
            >
              <TabIcon sessionId={sessionId} tab={tab} size={20} />
            </motion.button>
          </div>
        )}
        {what && !isAtEdge && (
          <Window
            key={what.tab.id}
            sessionId={sessionId}
            what={what}
            isUsed={isUsed}
            place={place}
            area={area}
            room={room}
            onOpen={() => bring()(what.tab.id)}
            onClose={() => put("closed")}
            onPlace={setPlace}
            onAway={() => put("edge")}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

/** At 0 its top is at the top, at 1 its bottom at the bottom, however high it is. */
const heightOf = ({ at }: FloatPlace) => ({ top: `${at * 100}%`, transform: `translateY(${-at * 100}%)` })

/** It grows out of its side of the talk. Into its tab it goes on growing, and over the edge the finger has taken it. */
const LOOKS = {
  away: { opacity: 0, scale: 0.86 },
  here: { opacity: 1, scale: 1, transition: { duration: duration.travel, ease: ease.out } },
  leave: (why: Leaves) =>
    why === "edge"
      ? { opacity: 0, transition: { duration: duration.popOut, delay: duration.press } }
      : why === "opened"
        ? { opacity: 0, scale: 1.12, transition: { duration: duration.pop, ease: ease.out } }
        : { opacity: 0, scale: 0.86, transition: { duration: duration.pop, ease: ease.in } },
}

type Point = { x: number; y: number }
/**
 * What the fingers do. `drag`: from where they went down, and how far off its place it was then. `to`: how wide they have
 * made it, once they have moved.
 */
type Hold =
  | { kind: "wait" | "drag"; down: Point; off: Point; speed: Speedometer }
  | { kind: "pinch"; apart: number; width: number; to?: number }
  | { kind: "resize"; x: number; width: number; to?: number }

function Window({
  sessionId,
  what,
  isUsed,
  place,
  area,
  room,
  onOpen,
  onClose,
  onPlace,
  onAway,
}: {
  sessionId: string
  what: Floated
  isUsed: boolean
  place: FloatPlace
  /** Where it can be, and how large that is. */
  area: RefObject<HTMLDivElement | null>
  room: Size | undefined
  onOpen: () => void
  onClose: () => void
  onPlace: (place: FloatPlace) => void
  onAway: () => void
}) {
  const isPhone = useMode() === "stack"
  const isCovered = !usePageShown()
  const box = useRef<HTMLDivElement>(null)
  const hold = useRef<Hold>(undefined)
  const fingers = useRef(new Map<number, Point>())
  /** What was done was no press: the click after it is none. */
  const moved = useRef(false)
  const still = useReducedMotion()
  /** While it is made larger or smaller. */
  const [pulled, setPulled] = useState<number>()
  const { tab, kind } = what
  const own = usePlace(sessionId)
  const title = tab.kind === "desktop" ? own.name : titleOf(sessionId, tab)
  const width = pulled ?? widthOf(kind, isPhone, place.size, room)
  const { side } = place
  const resize = (now: Extract<Hold, { width: number }>, to: number) => {
    if (!room) return
    now.to = fit(kind, to, room)
    setPulled(now.to)
  }
  const keepSize = (to: number | undefined) => {
    setPulled(undefined)
    onPlace({ ...place, size: to === undefined ? undefined : sizeOf(kind, isPhone, to) })
  }

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return
    const { clientX: x, clientY: y } = event
    if (event.isPrimary) {
      fingers.current.clear()
      moved.current = false
    }
    fingers.current.set(event.pointerId, { x, y })
    const [one, two] = [...fingers.current.values()]
    if (one && two && fingers.current.size === 2) {
      moved.current = true
      box.current!.style.translate = ""
      for (const id of fingers.current.keys()) box.current!.setPointerCapture(id)
      hold.current = { kind: "pinch", apart: Math.max(1, Math.hypot(one.x - two.x, one.y - two.y)), width }
    } else if (!two) hold.current = { kind: "wait", down: { x, y }, off: { x: 0, y: 0 }, speed: new Speedometer() }
  }
  const onPointerMove = (event: PointerEvent) => {
    const now = hold.current
    const at = box.current
    if (!now || !at || !fingers.current.has(event.pointerId)) return
    // It was let go unseen, such as over the menu of a right click: it must not stick to the pointer. Only a mouse can be:
    // of a finger that the window takes over from what it went down on, Safari says there that no button is held.
    if (event.buttons === 0) {
      if (event.pointerType === "mouse") letGo(event)
      return
    }
    const { clientX: x, clientY: y } = event
    fingers.current.set(event.pointerId, { x, y })
    if (now.kind === "pinch") {
      const [one, two] = [...fingers.current.values()]
      if (one && two) resize(now, (now.width * Math.hypot(one.x - two.x, one.y - two.y)) / now.apart)
      return
    }
    if (now.kind === "resize") return resize(now, now.width + (side === "left" ? x - now.x : now.x - x))
    if (now.kind === "wait") {
      // A quick one is off the window with its first step.
      if (event.type !== "pointerleave" && Math.hypot(x - now.down.x, y - now.down.y) < SLOP) return
      now.kind = "drag"
      moved.current = true
      // Not before: what is captured is not clicked.
      at.setPointerCapture(event.pointerId)
      at.dataset.held = ""
      // It may still be on its way: it is taken from there.
      const from = at.getBoundingClientRect()
      for (const one of at.getAnimations()) one.cancel()
      const home = at.getBoundingClientRect()
      now.off = { x: from.left - home.left, y: from.top - home.top }
    }
    now.speed.add({ x, y }, event.timeStamp)
    at.style.translate = `${now.off.x + x - now.down.x}px ${now.off.y + y - now.down.y}px`
  }
  const letGo = (event: PointerEvent) => {
    if (!fingers.current.delete(event.pointerId)) return
    const now = hold.current
    const at = box.current
    hold.current = undefined
    if (!now || !at || now.kind === "wait") return
    if ("width" in now) {
      // Nothing was pulled: a press on the handle.
      if (now.to !== undefined) keepSize(now.to)
      return
    }
    delete at.dataset.held
    const from = at.getBoundingClientRect()
    const isStopped = event.type === "pointercancel" || event.type === "lostpointercapture"
    const speed = isStopped ? { x: 0, y: 0 } : now.speed.at(event.timeStamp)
    const { isAway, ...to } = landing(from, speed, area.current!.getBoundingClientRect(), side)
    if (isAway && !isStopped) {
      const { x, y } = { x: now.off.x + event.clientX - now.down.x, y: now.off.y + event.clientY - now.down.y }
      const edge = area.current!.getBoundingClientRect()
      const rest = to.side === "left" ? edge.left - from.right : edge.right - from.left
      if (!still)
        at.animate(
          { translate: [`${x}px ${y}px`, `${x + rest}px ${y}px`] },
          { duration: duration.pop * 1000, easing: `cubic-bezier(${ease.out.join()})`, fill: "forwards" },
        )
      onPlace({ ...place, ...to })
      onAway()
      return
    }
    flushSync(() => {
      if (!isStopped) onPlace({ ...place, ...to })
    })
    goHome(at, from, speed)
  }
  const goHome = (at: HTMLElement, from: DOMRect, speed: Point) => {
    at.style.translate = ""
    if (still) return
    const home = at.getBoundingClientRect()
    const { translate, duration: ms } = wayHome({ x: from.left - home.left, y: from.top - home.top }, speed)
    at.animate({ translate }, ms)
  }
  /** The system took the pointer away. One that goes from a part of the window to the window itself is still held. */
  const onLost = (event: PointerEvent) => {
    if (event.target !== event.currentTarget) return
    if (event.currentTarget === box.current || hold.current?.kind === "resize") letGo(event)
  }
  /** Escape puts it back as it was, and does nothing else then. */
  const onEscape = useEffectEvent((event: globalThis.KeyboardEvent) => {
    const now = hold.current
    const at = box.current
    if (event.key !== "Escape" || !now || !at || now.kind === "wait") return
    event.preventDefault()
    event.stopImmediatePropagation()
    hold.current = undefined
    fingers.current.clear()
    setPulled(undefined)
    if (now.kind !== "drag") return
    delete at.dataset.held
    goHome(at, at.getBoundingClientRect(), { x: 0, y: 0 })
  })
  useEffect(() => {
    const listen = (event: globalThis.KeyboardEvent) => onEscape(event)
    window.addEventListener("keydown", listen, true)
    return () => window.removeEventListener("keydown", listen, true)
  }, [])
  const onHandle = (event: PointerEvent) => {
    if (event.button !== 0 || !event.isPrimary) return
    event.stopPropagation()
    moved.current = true
    fingers.current = new Map([[event.pointerId, { x: event.clientX, y: event.clientY }]])
    // Not the window: the handle would not hear of a double click.
    event.currentTarget.setPointerCapture(event.pointerId)
    hold.current = { kind: "resize", x: event.clientX, width }
  }
  const onKey = (event: KeyboardEvent) => {
    const by = { ArrowUp: KEY_STEP, ArrowRight: KEY_STEP, ArrowDown: -KEY_STEP, ArrowLeft: -KEY_STEP }[event.key]
    if (!by || !room) return
    event.preventDefault()
    keepSize(fit(kind, width + by, room))
  }
  // The corner that is free to move: towards the talk, and away from the nearer end.
  const isLow = place.at > 0.5
  return (
    <div
      ref={box}
      role="group"
      data-float=""
      aria-label={isUsed ? `The agent uses ${title}` : title}
      className="group/float pointer-events-auto absolute touch-none select-none"
      style={{ ...heightOf(place), [side]: GAP, width }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerMove}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onLostPointerCapture={onLost}
      // The one that ends a drag.
      onClickCapture={(event) => {
        if (moved.current && event.detail > 0) event.stopPropagation()
      }}
    >
      <motion.div
        data-float-look=""
        variants={LOOKS}
        initial="away"
        animate="here"
        exit="leave"
        style={{ originX: side === "left" ? 0 : 1, originY: place.at }}
      >
        <div className="overflow-hidden rounded-xl bg-(--raised) shadow-lg transition-[scale] duration-(--dur-tint) group-data-held/float:scale-[1.02]">
          <div className="flex h-8 items-center gap-1.5 pr-1 pl-2 text-xs">
            <TabIcon sessionId={sessionId} tab={tab} size={16} />
            <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
            {isUsed && <Stop sessionId={sessionId} tab={tab} title={title} />}
            <Button
              variant="ghost"
              size="icon-xs"
              className="text-muted-foreground"
              aria-label={`Hide ${title}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={onClose}
            >
              <XIcon />
            </Button>
          </div>
          <button
            type="button"
            aria-label={`Open ${title}`}
            className="relative block w-full overflow-clip border-t bg-(--surface-2)"
            style={{ aspectRatio: SHAPES[kind] }}
            onMouseDown={(event) => event.preventDefault()}
            onClick={onOpen}
          >
            {what.kind === "app" ? (
              <span
                key={what.app.id}
                // The person uses it in its tab.
                inert
                className="pointer-events-none absolute top-0 left-0 block origin-top-left"
                style={{ ...APP, scale: `${width / APP.width}` }}
              >
                <AppSlot host={what.host} covered={isCovered} onExpand={onOpen} floats />
              </span>
            ) : (
              <Picture key={what.tab.id} sessionId={sessionId} tab={what.tab} isUsed={isUsed} />
            )}
          </button>
        </div>
        <span
          aria-hidden
          className={`absolute inset-y-0 w-2.5 cursor-ew-resize pointer-coarse:hidden ${side === "left" ? "-right-1.5" : "-left-1.5"}`}
          onPointerDown={onHandle}
          onLostPointerCapture={onLost}
          onMouseDown={(event) => event.preventDefault()}
          // As large as it is by itself.
          onDoubleClick={() => keepSize(undefined)}
        />
        <span
          role="slider"
          tabIndex={0}
          aria-label={`Size of ${title}`}
          aria-valuenow={width}
          className={`absolute size-5 opacity-0 transition-opacity duration-(--dur-tint) group-hover/float:opacity-100 focus-visible:opacity-100 pointer-coarse:size-11 pointer-coarse:opacity-100 ${isLow ? "-top-1.5 pointer-coarse:-top-3.5" : "-bottom-1.5 pointer-coarse:-bottom-3.5"} ${side === "left" ? "-right-1.5 pointer-coarse:-right-3.5" : "-left-1.5 pointer-coarse:-left-3.5"} ${isLow === (side === "left") ? "cursor-nesw-resize" : "cursor-nwse-resize"}`}
          onPointerDown={onHandle}
          onLostPointerCapture={onLost}
          onMouseDown={(event) => event.preventDefault()}
          // As large as it is by itself.
          onDoubleClick={() => keepSize(undefined)}
          onKeyDown={onKey}
        >
          <span
            className={`absolute size-3.5 border-(--muted-foreground) pointer-coarse:size-4.5 ${isLow ? "top-0.5 border-t-2 pointer-coarse:top-2 pointer-coarse:border-t-3" : "bottom-0.5 border-b-2 pointer-coarse:bottom-2 pointer-coarse:border-b-3"} ${side === "left" ? "right-0.5 border-r-2 pointer-coarse:right-2 pointer-coarse:border-r-3" : "left-0.5 border-l-2 pointer-coarse:left-2 pointer-coarse:border-l-3"} ${isLow ? (side === "left" ? "rounded-tr-xl" : "rounded-tl-xl") : side === "left" ? "rounded-br-xl" : "rounded-bl-xl"}`}
          />
        </span>
      </motion.div>
    </div>
  )
}

function Picture({
  sessionId,
  tab,
  isUsed,
}: {
  sessionId: string
  tab: Extract<Floated, { kind: "picture" }>["tab"]
  isUsed: boolean
}) {
  const { active } = usePage()
  const isVisible = useIsVisible()
  const own = usePlace(sessionId)
  const other = usePlaceWith(tab.kind === "screen" ? tab.of : sessionId)
  const place = tab.kind === "screen" ? other : own
  const pages = useAtomValue(pagesHereAtom)
  const here = tab.kind === "web" && showsPages(own.isHere) ? pages.find(({ tabId }) => tabId === tab.id) : undefined
  const isOpen = usePageView(here?.live)?.status === "open"
  if (here && isOpen) return active && <PageOver tabId={tab.id} page={here.live} />
  return place && <LivePicture sessionId={sessionId} tab={tab} place={place} isLive={isUsed && active && isVisible} />
}

/** Ends that the agent uses this computer. */
function Stop({ sessionId, tab, title }: { sessionId: string; tab: Floated["tab"]; title: string }) {
  const own = usePlace(sessionId)
  const other = usePlaceWith(tab.kind === "screen" ? tab.of : sessionId)
  const place = tab.kind === "screen" ? other : tab.kind === "desktop" ? own : undefined
  if (!place || !computerUsers(place).some((one) => one.sessionId === sessionId && !one.isBlocked)) return null
  return (
    <Button
      variant="ghost"
      size="xs"
      className="text-muted-foreground"
      aria-label={`Stop using ${title}`}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => void place.node.request("computer_use/stop", { sessionId }).then(() => {}, tell)}
    >
      Stop
    </Button>
  )
}
