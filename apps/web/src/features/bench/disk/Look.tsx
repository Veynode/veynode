import type { DiskEntry } from "@veynode/protocol"
import { useStackState } from "@veynode/navigation/react"
import { Button, useCloseRequest } from "@veynode/ui"
import { atom } from "jotai"
import { ChevronLeftIcon, ChevronRightIcon, Maximize2Icon, Minimize2Icon, XIcon } from "lucide-react"
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { createPortal } from "react-dom"

import type { Place } from "../../../data/nodes"
import { Looked, type Wish } from "./Looked"
import { nameOf } from "./where"

/** The tab whose chosen file is seen over the window. Only one at a time. `leaves`: it is on its way back. */
export const lookingAtom = atom<{ tab: string; leaves?: true }>()

const ZOOMS_MS = 220
/** Before anything is known of it. */
const FIRST: Wish = { width: 640, height: 440, free: true }

type LookProps = {
  place: Place
  path: string
  entry: DiskEntry
  /** Of several that are chosen: which one it is, and how many there are. */
  among: { at: number; of: number } | undefined
  leaves: boolean
  /** What stands for it in the folder, where it comes from and goes back to. */
  thumbOf: () => Element | null | undefined
  onStep: (by: 1 | -1) => void
  onOpen: () => void
  onClose: () => void
  onGone: () => void
  /** The keys are the folder's, wherever the person clicked. */
  onKeyDown: (e: KeyboardEvent) => void
  onKeyUp: (e: KeyboardEvent) => void
}

/** What is chosen, large, over all else. It takes neither the focus nor the mouse from the folder, which goes on under it. */
export function Look(props: LookProps) {
  const { place, path, entry, among, leaves, thumbOf, onStep, onOpen, onClose, onGone, onKeyDown, onKeyUp } = props
  const box = useRef<HTMLDivElement>(null)
  // Of the one before, until this one says how large it is.
  const [wish, setWish] = useState(FIRST)
  const [isFull, setFull] = useState(false)
  const [moved, setMoved] = useState({ x: 0, y: 0 })
  const held = useRef<{ x: number; y: number }>(undefined)

  const { overlays } = useStackState()
  // Not under a dialog, which is in the history: Back would close this one first.
  useCloseRequest(!leaves && overlays.length === 0, onClose)

  const zoom = useEffectEvent((isBack: boolean) => {
    const thumb = thumbOf()?.getBoundingClientRect()
    const { x, y, width, height } = box.current!.getBoundingClientRect()
    const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches
    const small =
      thumb && thumb.width > 0 && !isStill
        ? `translate(${thumb.x + thumb.width / 2 - x - width / 2}px, ${thumb.y + thumb.height / 2 - y - height / 2}px) scale(${thumb.width / width}, ${thumb.height / height})`
        : "none"
    const frames = [
      { opacity: 0, transform: small },
      { opacity: 1, transform: "none" },
    ]
    return box.current!.animate(isBack ? frames.toReversed() : frames, {
      duration: ZOOMS_MS,
      easing: "cubic-bezier(0.32, 0.72, 0, 1)",
      fill: isBack ? "forwards" : "none",
    })
  })
  useLayoutEffect(() => void zoom(false), [])
  const gone = useEffectEvent(onGone)
  useEffect(() => {
    if (!leaves) return
    box.current!.querySelector<HTMLMediaElement>("video, audio")?.pause()
    const going = zoom(true)
    going.finished.then(gone, () => {})
    return () => going.cancel()
  }, [leaves])

  const drag = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || isFull || (e.target as Element).closest("button")) return
      e.currentTarget.setPointerCapture(e.pointerId)
      held.current = { x: e.clientX - moved.x, y: e.clientY - moved.y }
    },
    onPointerMove: (e: PointerEvent) => {
      if (!held.current) return
      // Its title stays in the window, or nobody could take it again.
      const [far, low] = [innerWidth / 2, innerHeight / 2]
      setMoved({
        x: Math.max(-far, Math.min(far, e.clientX - held.current.x)),
        y: Math.max((box.current!.offsetHeight - innerHeight) / 2, Math.min(low, e.clientY - held.current.y)),
      })
    },
    onPointerUp: () => (held.current = undefined),
    onPointerCancel: () => (held.current = undefined),
    onDoubleClick: (e: { target: EventTarget }) => !(e.target as Element).closest("button") && setFull(!isFull),
  }
  const fullLabel = isFull ? "As large as it is" : "As large as the window"
  return createPortal(
    <div
      ref={box}
      data-slot="disk-look"
      data-full={isFull ? "" : undefined}
      data-free={wish.free ? "" : undefined}
      role="dialog"
      aria-label={`Quick look: ${nameOf(entry.name)}`}
      tabIndex={-1}
      inert={leaves}
      style={
        {
          "--wide": wish.width,
          "--high": wish.height,
          translate: isFull ? undefined : `${moved.x}px ${moved.y}px`,
        } as CSSProperties
      }
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
    >
      {/* A button that is pressed leaves the keys with the folder. */}
      <header onMouseDown={(e) => e.preventDefault()} {...drag}>
        <Button variant="ghost" size="icon-sm" aria-label="Close" title="Close" onClick={onClose}>
          <XIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={fullLabel}
          title={fullLabel}
          aria-pressed={isFull}
          onClick={() => setFull(!isFull)}
        >
          {isFull ? <Minimize2Icon /> : <Maximize2Icon />}
        </Button>
        <b>{nameOf(entry.name)}</b>
        {among && (
          <>
            <Button variant="ghost" size="icon-sm" aria-label="The one before" onClick={() => onStep(-1)}>
              <ChevronLeftIcon />
            </Button>
            <small>
              {among.at + 1} of {among.of}
            </small>
            <Button variant="ghost" size="icon-sm" aria-label="The next one" onClick={() => onStep(1)}>
              <ChevronRightIcon />
            </Button>
          </>
        )}
        <Button variant="outline" size="sm" onClick={onOpen}>
          Open
        </Button>
      </header>
      <Looked key={path} place={place} path={path} entry={entry} onWish={setWish} />
    </div>,
    document.body,
  )
}
