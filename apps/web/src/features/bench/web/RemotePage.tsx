import { Button, Spinner } from "@veynode/ui"
import { ClipboardPasteIcon, KeyboardIcon } from "lucide-react"
import { type CSSProperties, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react"

import { playerOn, readFrame } from "../../../shell/frames"
import { LastPictures } from "../../../shell/last-pictures"
import { Pointer } from "../../../shell/pad/Pointer"
import { ScrollStick } from "../../../shell/pad/ScrollStick"
import { TouchPad } from "../../../shell/pad/TouchPad"
import { useAboveFold } from "../../../shell/pad/use-above-fold"
import { useView } from "../../../shell/pad/use-view"
import { ZoomHint } from "../../../shell/pad/hints"
import { useIsDark } from "../../../shell/theme"
import { assign } from "../assign"
import { AgentPointer } from "./AgentPointer"
import { pasteInto } from "./clipboard"
import { shapeOf } from "./cursors"
import { isVideo, type LivePage, pictureOf } from "./page"
import { PageKeyRow } from "./PageKeyRow"
import { usePagePad } from "./use-page-pad"
import { useRemoteInput } from "./use-remote-input"
import { usePageView } from "./use-page"

/** So long the last picture stays over the first one of now. */
const SETTLED_MS = 200
/** By their tabs, some 100 KB each. */
const lasts = new LastPictures(6)

/**
 * The picture of a page that runs on the session's computer, with the person's pointer, fingers and keys on it. `pads`:
 * it is shown as on a computer, to fingers. They have a trackpad then, and the picture follows the pointer. It is
 * `overPad` px high over that, also while there is a keyboard, which takes from the trackpad first. On its side a phone
 * has the picture alone, black around it, with the keys beside it. `onWriting`: the keyboard is for the page, or no more.
 */
export function RemotePage({
  tabId,
  page,
  drawn,
  active,
  pads,
  overPad,
  onWriting,
}: {
  tabId: string
  page: LivePage
  drawn: { width: number; height: number; scale: number }
  active: boolean
  pads: boolean
  overPad: number
  onWriting: (writes: boolean) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const [shown, setShown] = useState(false)
  const { cursor, ground, inField, status } = usePageView(page)
  const { width, height, scale } = drawn
  const isDark = useIsDark()
  /** What a picture of it has to be like to stand in for it. */
  const look = `${width} ${isDark ? "dark" : "light"}`
  const [before] = useState(() => (pads ? undefined : lasts.of(tabId, look)))
  const lookNow = useEffectEvent(() => (pads || !shown ? undefined : look))
  const isOpen = active && status === "open"
  const { offersKeys, writes } = useRemoteInput({ page, canvas, field, scale, active: isOpen, pads, onWriting })

  const frame = useRef<HTMLDivElement>(null)
  useAboveFold(frame, pads)
  const layer = useRef<HTMLDivElement>(null)
  const pointer = useRef<HTMLDivElement>(null)
  const [pad, setPad] = useState<HTMLDivElement | null>(null)
  const [drags, setDrags] = useState(false)
  const size = useRef({ width, height })
  useLayoutEffect(() => {
    size.current = { width, height }
  }, [width, height])
  const view = useView({
    ...{ frame, pointer, picture: size, active: pads },
    show: (_frame, view) => {
      if (!layer.current) return
      layer.current.style.transform = view
        ? `translate(${view.left}px, ${view.top}px) scale(${view.scale / scale})`
        : ""
    },
  })
  const redraw = useEffectEvent(() => view.zoom(1))
  useLayoutEffect(() => redraw(), [width, height, scale])
  const scroll = usePagePad({
    page,
    canvas,
    pad,
    field,
    size: { width, height },
    view,
    active: pads && isOpen,
    onDrag: setDrags,
  })

  // On a screen with 1.25 px for each it may begin between two of them, and all of it would blur.
  useLayoutEffect(() => {
    const picture = canvas.current
    if (!picture || pads) return
    picture.style.transform = ""
    const { left, top } = picture.getBoundingClientRect()
    const toNext = (at: number) => `${Math.ceil(at * devicePixelRatio - 0.01) / devicePixelRatio - at}px`
    // Not `left` and `top`, which are rounded to a 64th of a px: that is enough to blur it.
    picture.style.transform = `translate(${toNext(left)}, ${toNext(top)})`
  }, [width, height, scale, pads, shown])

  useEffect(() => {
    if (!canvas.current) return
    let newest = 0
    let showing: ReturnType<typeof setTimeout> | undefined
    const player = playerOn(canvas.current, {
      decoded: (_generation, sequence) => page.drawn(sequence),
      // In the first one the page may still be on its way to its size here.
      shown: () => void (showing = setTimeout(() => setShown(true), before ? SETTLED_MS : 0)),
      failed: () => page.showAgain(),
    })
    const draw: LivePage["onPicture"] = (kind, bytes) => {
      if (isVideo(kind)) {
        const frame = readFrame(bytes)
        if (frame) player.play(frame)
        return
      }
      pictureOf(bytes).then(
        ({ number, picture }) => {
          page.drawn(number)
          // Two are read side by side, and the simpler one is through first.
          if (number < newest) return picture.close()
          newest = number
          player.draw(picture)
        },
        () => {},
      )
    }
    assign(page, { onPicture: draw })
    return () => {
      assign(page, { onPicture: undefined })
      clearTimeout(showing)
      const look = lookNow()
      // It is read at once, and only made into a file later.
      if (look !== undefined) void lasts.keep(tabId, look, player.copy())
      player.close()
    }
  }, [page, tabId, before])

  // Not a frame of another site: the page would move under the press that has just gone into it.
  useEffect(() => {
    if (inField === true) page.showField()
  }, [page, inField])

  return (
    <>
      {/* A tap on any of it is for the page, which has the keyboard. */}
      <div
        data-keyboard-keep={pads ? "" : undefined}
        className={
          pads
            ? "@container-[size]/desk absolute inset-0 flex flex-col pb-(--page-foot) sideways:bg-black sideways:pb-0"
            : "contents"
        }
      >
        <div
          ref={frame}
          data-over-pad={pads ? "" : undefined}
          className={
            pads
              ? "relative min-h-0 flex-[0_1_var(--over-pad)] overflow-clip [-webkit-touch-callout:none] select-none sideways:flex-1"
              : "absolute inset-0 overflow-clip"
          }
          style={pads ? ({ "--over-pad": `${overPad}px` } as CSSProperties) : undefined}
        >
          {/* Where the page ends above the foot of the screen its color goes on: from the first picture, and later softly. */}
          {shown && (
            <div
              className={`absolute inset-0 transition-colors duration-300 ${pads ? "sideways:hidden" : ""}`}
              style={{ backgroundColor: ground }}
            />
          )}
          <div
            ref={layer}
            className={pads ? "absolute top-0 left-0 origin-top-left" : ""}
            style={pads ? { width: width * scale, height: height * scale } : undefined}
          >
            <canvas
              ref={canvas}
              // As high as the picture is: until one of another size comes, this one is cut, or the color goes on under it.
              className="relative block touch-none select-none"
              // And not as wide as the room, which may be a px less: made to fit, it would blur.
              style={{ cursor: shown ? cursor : undefined, width: width * scale }}
            />
            {pads && <AgentPointer page={page} drawn={drawn} />}
          </div>
          {pads && <Pointer ref={pointer} shape={shapeOf(cursor)} drags={drags} />}
          {pads && shown && <ZoomHint />}
        </div>
        {pads && (
          <>
            <div className="grid flex-none grid-cols-[1fr_auto_1fr] items-center px-3 pt-2.5 portrait:max-md:pr-[max(12px,var(--stack-inset-right,0px))] portrait:max-md:pl-[max(12px,var(--stack-inset-left,0px))] sideways:hidden in-data-keyboard:[@container_desk_(max-height:480px)]:hidden">
              <span />
              <ScrollStick onScroll={scroll} />
              <Button
                variant="secondary"
                size="icon"
                className="justify-self-end [--control:40px]"
                aria-label="Paste"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pasteInto(page)}
              >
                <ClipboardPasteIcon />
              </Button>
            </div>
            {/* Over a keyboard there may be no room for it, nor for its shadow: the picture is a trackpad as well. */}
            <div className="@container-[size] min-h-0 flex-1 sideways:hidden">
              <div className="flex h-full flex-col [@container_(max-height:60px)]:invisible">
                <TouchPad ref={setPad} drags={drags} />
              </div>
            </div>
            <PageKeyRow page={page} onKeyboard={writes} />
          </>
        )}
      </div>
      {/* What is pressed on the picture gives it the focus. It is where the person writes, or iOS moves the page. */}
      <textarea
        ref={field}
        aria-label="The page"
        data-page-keys=""
        data-takes-keys=""
        tabIndex={active ? 0 : -1}
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className="pointer-events-none absolute top-1/3 left-1/2 size-px resize-none text-base opacity-0 outline-none"
      />
      {!shown && status !== "taken" && status !== "ended" && (
        <div
          className={`absolute inset-0 grid place-items-center overflow-clip bg-background pb-(--page-foot) ${pads ? "sideways:bg-black sideways:text-white" : ""}`}
        >
          {/* As it was when it was left. If the page takes longer than usual, it says so on it. */}
          {before && <img src={before} alt="" className="absolute inset-x-0 top-0 w-full" />}
          <div
            className={
              before
                ? "relative rounded-full bg-background p-2 shadow-sm transition-opacity delay-1000 starting:opacity-0"
                : ""
            }
          >
            <Spinner />
          </div>
        </div>
      )}
      {offersKeys && !pads && (
        <Button
          variant="outline"
          className="absolute right-3 bottom-[calc(12px+var(--page-foot))] bg-background shadow-md in-data-keyboard:bottom-5"
          onClick={writes}
        >
          <KeyboardIcon /> Keyboard
        </Button>
      )}
    </>
  )
}
