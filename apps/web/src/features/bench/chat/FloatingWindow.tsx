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
import { atom, useAtom, useAtomValue, useSetAtom } from "jotai"
import { XIcon } from "lucide-react"
import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { flushSync } from "react-dom"

import { usePlace, usePlaceWith } from "../../../data/node"
import { computerUsers } from "../../../shell/computer-use"
import { tell } from "../../../shell/tell"
import { savedBySession } from "../../../shell/use-saved"
import { useIsVisible } from "../../../shell/use-visible"
import { TabIcon, titleOf } from "../look"
import { pagesHereAtom } from "../web/here"
import { showsPages, usePageView } from "../web/use-page"
import {
  APP_WIDTH,
  appHeight,
  fit,
  type FloatPlace,
  type Form,
  GAP,
  heightFor,
  homeOf,
  landing,
  pageForm,
  PICTURE,
  readPlace,
  sizeOf,
  wayHome,
  widthOf,
} from "./float-place"
import { type Floated, type Leaves, useFloating } from "./floating"
import { LivePicture } from "./LivePicture"
import { PageOver } from "./PageOver"
import { useOpenAtWork } from "./use-at-work"
import { type Size, useSize } from "./use-size"

const placeAtom = savedBySession("float-place", readPlace)
/** How large the pages and screens are that the window has shown, by session and tab: it has their shape at once the next time. */
const pageSizesAtom = atom<Record<string, { width: number; height: number } | undefined>>({})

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
  const [place, setPlace] = useAtom(useMemo(() => placeAtom(sessionId), [sessionId]))
  const open = useOpenAtWork(sessionId)
  const area = useRef<HTMLDivElement>(null)
  const room = useSize(area)
  const tab = what?.tab
  const out = place.side === "left" ? "-100%" : "100%"
  const form = useForm(sessionId, what)
  return (
    // Clear of the title bar, of the search under that, and of the composer with the button to the end over it.
    <div
      ref={area}
      className="pointer-events-none absolute inset-x-0 top-[calc(var(--title-inset,0px)+8px)] bottom-[calc(var(--composer-inset,0px)+52px)] z-1 in-data-finds:top-[calc(var(--title-inset,0px)+56px)]"
    >
      <AnimatePresence initial={false} custom={leaves}>
        {tab && isAtEdge && (
          <div
            key="edge"
            className={`absolute ${place.side === "left" ? "left-0" : "right-0"}`}
            style={topOf(place, EDGE_HEIGHT)}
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
            form={form}
            isUsed={isUsed}
            place={place}
            area={area}
            room={room}
            onOpen={() => open(what.tab)}
            onClose={() => put("closed")}
            onPlace={setPlace}
            onAway={() => put("edge")}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

/** The shape of what it shows. An App says how high it is; the next one of the same server is taken to be so too. */
function useForm(sessionId: string, what: Floated | undefined): Form {
  const { apps } = usePlace(sessionId).node
  const app = what?.kind === "app" ? what.app : undefined
  const said = useSyncExternalStore(
    apps.subscribe,
    () => app && apps.height(sessionId, app.id),
    () => undefined,
  )
  const [last, setLast] = useState<{ server: string; said: number }>()
  if (app && said && (last?.server !== app.server || last.said !== said)) setLast({ server: app.server, said })
  const pageSizes = useAtomValue(pageSizesAtom)
  if (!app) return what ? pageForm(pageSizes[`${sessionId} ${what.tab.id}`]) : PICTURE
  const height = said ?? (last?.server === app.server ? last.said : undefined)
  return { shape: APP_WIDTH / appHeight(height) }
}

/** Of the button at the edge, `h-13`. */
const EDGE_HEIGHT = 52

/**
 * At 0 its top is at the top, at 1 its bottom at the bottom. Not by a `transform` of its own height: the keyboard's move
 * goes on with the one it had at the start, and the window jumped at the end when it had become higher meanwhile.
 */
const topOf = ({ at }: FloatPlace, height: number) => ({ top: `calc(${at * 100}% - ${at * height}px)` })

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
 * made it, once they have moved. `room`: where the window can be. `at`: the part of the window that is between the two
 * fingers, which stays there, from 0 to 1.
 */
type Hold =
  | { kind: "wait" | "drag"; down: Point; off: Point; speed: Speedometer }
  | { kind: "pinch"; apart: number; width: number; to?: number; room: DOMRect; at: Point }
  | { kind: "resize"; x: number; width: number; to?: number; room: DOMRect; from: DOMRect }

/** It may still be on its way, or where a finger has it: it stays there. Answers where that is, and how far off its place. */
function take(at: HTMLElement): { from: DOMRect; off: Point } {
  const from = at.getBoundingClientRect()
  for (const one of at.getAnimations()) one.cancel()
  at.style.translate = ""
  const home = at.getBoundingClientRect()
  const off = { x: from.left - home.left, y: from.top - home.top }
  at.style.translate = `${off.x}px ${off.y}px`
  return { from, off }
}

const between = (one: Point, two: Point): Point => ({ x: (one.x + two.x) / 2, y: (one.y + two.y) / 2 })

function Window({
  sessionId,
  what,
  form,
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
  form: Form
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
  const { tab } = what
  const own = usePlace(sessionId)
  const title = tab.kind === "desktop" ? own.name : titleOf(sessionId, tab)
  const width = pulled ?? widthOf(form, isPhone, place.size, room)
  const { side } = place
  const look = useRef<HTMLDivElement>(null)
  const last = useRef({ width, room })
  // The keyboard of a phone leaves a large one less room: it gets smaller, and larger again, without a jump.
  useLayoutEffect(() => {
    const before = last.current
    last.current = { width, room }
    if (!isPhone || still || pulled !== undefined) return
    if (!before.room || before.room === room || before.width === width) return
    const animation = look.current?.animate(
      { scale: [before.width / width, 1] },
      { duration: duration.glide * 1000, easing: `cubic-bezier(${ease.out.join()})` },
    )
    // iOS draws nothing for a while as the keyboard sets off, and it would be over by then.
    animation?.pause()
    requestAnimationFrame(() => requestAnimationFrame(() => animation?.play()))
  }, [width, room, isPhone, still, pulled])
  const pending = useRef<{ frame: number; draw: () => void }>(undefined)
  const cancelResize = () => {
    if (pending.current) cancelAnimationFrame(pending.current.frame)
    pending.current = undefined
  }
  useLayoutEffect(() => cancelResize, [])
  /** `corner`: where its corner at the top left is to be, that wide. */
  const resize = (
    now: Extract<Hold, { width: number }>,
    to: number,
    corner: (width: number, height: number) => Point,
  ) => {
    if (!room) return
    const wide = fit(form, to, room)
    now.to = wide
    // Several pointers can move before the same frame. Only the last pair matters.
    const draw = () => {
      if (!box.current) return
      // Its size and its place in one picture, or it would tremble.
      flushSync(() => setPulled(wide))
      const home = homeOf(place, wide, form, now.room)
      const { x, y } = corner(wide, heightFor(wide, form.shape))
      box.current!.style.translate = `${x - home.x}px ${y - home.y}px`
    }
    if (pending.current) pending.current.draw = draw
    else
      pending.current = {
        draw,
        frame: requestAnimationFrame(() => {
          const next = pending.current
          pending.current = undefined
          next?.draw()
        }),
      }
  }
  const keepSize = (to: number | undefined, where: Partial<FloatPlace> = {}) => {
    setPulled(undefined)
    onPlace({ ...place, ...where, size: to === undefined ? undefined : sizeOf(form, isPhone, to) })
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
      cancelResize()
      moved.current = true
      for (const id of fingers.current.keys()) box.current!.setPointerCapture(id)
      const { from } = take(box.current!)
      const mid = between(one, two)
      hold.current = {
        kind: "pinch",
        apart: Math.max(1, Math.hypot(one.x - two.x, one.y - two.y)),
        width,
        room: area.current!.getBoundingClientRect(),
        at: { x: (mid.x - from.left) / from.width, y: (mid.y - from.top) / from.height },
      }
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
      if (!one || !two) return
      const mid = between(one, two)
      const to = (now.width * Math.hypot(one.x - two.x, one.y - two.y)) / now.apart
      return resize(now, to, (w, h) => ({ x: mid.x - now.at.x * w, y: mid.y - now.at.y * h }))
    }
    if (now.kind === "resize") {
      const { from, room: within } = now
      const to = now.width + (side === "left" ? x - now.x : now.x - x)
      // The corner across from the one that is pulled stays, as long as there is room.
      return resize(now, to, (w, h) => ({
        x: side === "left" ? from.left : from.right - w,
        y: Math.max(within.top, isTop ? from.bottom - h : Math.min(from.top, within.bottom - h)),
      }))
    }
    if (now.kind === "wait") {
      // A quick one is off the window with its first step.
      if (event.type !== "pointerleave" && Math.hypot(x - now.down.x, y - now.down.y) < SLOP) return
      now.kind = "drag"
      moved.current = true
      // Not before: what is captured is not clicked.
      at.setPointerCapture(event.pointerId)
      at.dataset.held = ""
      now.off = take(at).off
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
    delete at.dataset.held
    if ("width" in now) {
      const lastResize = pending.current
      cancelResize()
      lastResize?.draw()
      const from = at.getBoundingClientRect()
      // Undefined: nothing was pulled, as at a press on the handle.
      if (now.to !== undefined) {
        const { isAway: _, ...where } = landing(from, { x: 0, y: 0 }, now.room, side)
        flushSync(() => keepSize(now.to, where))
      }
      goHome(at, from, { x: 0, y: 0 })
      return
    }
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
    cancelResize()
    fingers.current.clear()
    delete at.dataset.held
    const from = at.getBoundingClientRect()
    flushSync(() => setPulled(undefined))
    goHome(at, from, { x: 0, y: 0 })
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
    hold.current = {
      kind: "resize",
      x: event.clientX,
      width,
      room: area.current!.getBoundingClientRect(),
      from: take(box.current!).from,
    }
  }
  const onKey = (event: KeyboardEvent) => {
    const by = { ArrowUp: KEY_STEP, ArrowRight: KEY_STEP, ArrowDown: -KEY_STEP, ArrowLeft: -KEY_STEP }[event.key]
    if (!by || !room) return
    event.preventDefault()
    keepSize(fit(form, width + by, room))
  }
  // The corner to pull: towards the talk, and away from the nearer end, but not where the button to hide it is.
  const isTop = place.at > 0.5 && side === "right"
  return (
    <div
      ref={box}
      role="group"
      data-float=""
      aria-label={isUsed ? `The agent uses ${title}` : title}
      className="group/float pointer-events-auto absolute touch-none select-none"
      style={{ ...topOf(place, heightFor(width, form.shape)), [side]: GAP, width }}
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
        ref={look}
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
              // For a finger it is larger than it looks, into what is around it.
              className="text-muted-foreground pointer-coarse:relative pointer-coarse:z-1 pointer-coarse:after:absolute pointer-coarse:after:top-0 pointer-coarse:after:-right-1 pointer-coarse:after:-bottom-3 pointer-coarse:after:-left-2"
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
            style={{ aspectRatio: form.shape }}
            onMouseDown={(event) => event.preventDefault()}
            onClick={onOpen}
          >
            {what.kind === "app" ? (
              <span
                key={what.app.id}
                // The person uses it in its tab.
                inert
                className="pointer-events-none absolute top-0 left-0 block origin-top-left"
                style={{ width: APP_WIDTH, height: APP_WIDTH / form.shape, scale: `${width / APP_WIDTH}` }}
              >
                <AppSlot host={what.host} covered={isCovered} onExpand={onOpen} floats />
              </span>
            ) : (
              <Picture key={what.tab.id} sessionId={sessionId} tab={what.tab} isUsed={isUsed} />
            )}
            {/* A finger is to reach the window, not what it shows: on an iPhone, an App kept it from being dragged there. */}
            <span className="absolute inset-0" />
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
          className={`absolute size-5 opacity-0 transition-opacity duration-(--dur-tint) group-hover/float:opacity-100 focus-visible:opacity-100 pointer-coarse:size-11 pointer-coarse:opacity-100 ${isTop ? "-top-1.5 pointer-coarse:-top-3.5" : "-bottom-1.5 pointer-coarse:-bottom-3.5"} ${side === "left" ? "-right-1.5 pointer-coarse:-right-3.5" : "-left-1.5 pointer-coarse:-left-3.5"} ${isTop === (side === "left") ? "cursor-nesw-resize" : "cursor-nwse-resize"}`}
          onPointerDown={onHandle}
          onLostPointerCapture={onLost}
          onMouseDown={(event) => event.preventDefault()}
          // As large as it is by itself.
          onDoubleClick={() => keepSize(undefined)}
          onKeyDown={onKey}
        >
          <span
            className={`absolute size-3.5 border-(--muted-foreground) pointer-coarse:size-4.5 ${isTop ? "top-0.5 border-t-2 pointer-coarse:top-2 pointer-coarse:border-t-3" : "bottom-0.5 border-b-2 pointer-coarse:bottom-2 pointer-coarse:border-b-3"} ${side === "left" ? "right-0.5 border-r-2 pointer-coarse:right-2 pointer-coarse:border-r-3" : "left-0.5 border-l-2 pointer-coarse:left-2 pointer-coarse:border-l-3"} ${isTop ? "rounded-tl-xl" : side === "left" ? "rounded-br-xl" : "rounded-bl-xl"}`}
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
  const setPageSizes = useSetAtom(pageSizesAtom)
  const onSize = ({ width, height }: { width: number; height: number }) =>
    setPageSizes((sizes) => {
      const id = `${sessionId} ${tab.id}`
      const known = sizes[id]
      return known?.width === width && known.height === height ? sizes : { ...sizes, [id]: { width, height } }
    })
  if (here && isOpen) return active && <PageOver tabId={tab.id} page={here.live} onSize={onSize} />
  return (
    place && (
      <LivePicture
        sessionId={sessionId}
        tab={tab}
        place={place}
        isLive={isUsed && active && isVisible}
        onSize={onSize}
      />
    )
  )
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
