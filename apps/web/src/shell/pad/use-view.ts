import { type RefObject, useCallback, useEffectEvent, useLayoutEffect, useRef } from "react"

import { fullScale, lookAt, moveView, NEARLY, type Place, pushView, type Size, type View, wholeScale } from "./view"

// Out here: React Compiler skips a hook that writes to an element it was given.
function placePointer(pointer: HTMLElement, view: View, at: Place, size: Size) {
  const [x, y] = [at.x * size.width, at.y * size.height]
  pointer.style.translate = `${view.left + x * view.scale}px ${view.top + y * view.scale}px`
  pointer.style.setProperty("--scale", `${view.scale}`)
}

/**
 * For fingers, which cannot point at what is small: the picture is larger than its frame and follows the pointer. An
 * upright phone starts so, and one on its side with the whole screen, which fits it. With a mouse all of it is seen.
 * `free`: they point at the picture itself, which begins whole and stays where they have put it.
 * `picture`: how large it is in px of its own. `show` draws it so, or without a view as it is by itself.
 */
export function useView({
  frame,
  picture,
  pointer,
  active,
  free = false,
  show,
}: {
  frame: RefObject<HTMLElement | null>
  picture: RefObject<Size | null>
  pointer: RefObject<HTMLElement | null>
  active: boolean
  free?: boolean
  show: (frame: Size, view: View | undefined) => void
}) {
  const view = useRef<View>(undefined)
  const at = useRef<Place>({ x: 0.5, y: 0.5 })
  /** The person has made it larger than all of it. */
  const zoomed = useRef(false)
  const showNow = useRef(show)
  useLayoutEffect(() => {
    showNow.current = show
  })

  const drawAs = useCallback(
    (viewed: (frame: DOMRect, picture: Size) => View) => {
      const [box, size] = [frame.current?.getBoundingClientRect(), picture.current]
      if (!box || !size) return
      const next = viewed(box, size)
      view.current = next
      showNow.current(box, next)
      if (pointer.current) placePointer(pointer.current, next, at.current, size)
    },
    [frame, picture, pointer],
  )
  /** So that the pointer is seen. `scaled`: the scale to draw it at, from the frame and the picture. */
  const draw = useCallback(
    (scaled: (frame: Size, picture: Size) => number, keeps = false) =>
      drawAs((box, size) => lookAt(box, size, at.current, scaled(box, size), view.current, keeps)),
    [drawAs],
  )
  const reset = useEffectEvent((box: Size) => show(box, undefined))

  useLayoutEffect(() => {
    const box = frame.current
    if (!active || !box || !matchMedia("(pointer: coarse)").matches) return
    let width = 0
    const observer = new ResizeObserver(() => {
      // The keyboard takes from the height only, and the words stay as large as they were.
      const keyboard = document.documentElement.dataset.keyboard
      const isWriting = keyboard === "" || keyboard === "leaving"
      if (box.clientWidth === width && view.current && (!free || zoomed.current || isWriting))
        // Of a tablet the tabs go at once and the keyboard comes slowly: there is more room for a moment.
        return draw(() => view.current!.scale, free && isWriting)
      width = box.clientWidth
      view.current = undefined
      zoomed.current = false
      draw(!free && box.clientHeight > width ? fullScale : wholeScale)
    })
    observer.observe(box)
    return () => {
      observer.disconnect()
      view.current = undefined
      reset({ width: box.clientWidth, height: box.clientHeight })
    }
  }, [active, free, frame, draw])

  return {
    /** How it is drawn now. */
    now: () => view.current,
    /** `stays`: what is seen of the picture does not follow, as the finger is there already. */
    point: (place: Place, stays = false) => {
      at.current = place
      const now = view.current
      if (now) drawAs((box, size) => (stays ? now : lookAt(box, size, place, now.scale, now)))
    },
    /** Two fingers move it by so many px, and make it so many times as large, around `middle` on the screen. */
    move: (x: number, y: number, by: number, middle: Place) => {
      const now = view.current
      if (!now) return
      drawAs((box, size) => {
        const next = moveView(box, size, now, x, y, by, { x: middle.x - box.left, y: middle.y - box.top })
        if (by !== 1) zoomed.current = next.scale > wholeScale(box, size) * 1.01
        return next
      })
    },
    /** A mouse has gone from one place on the screen to another. */
    push: (from: Place, to: Place) => {
      const now = view.current
      if (!now) return
      drawAs((box, size) => {
        const inFrame = ({ x, y }: Place) => ({ x: x - box.left, y: y - box.top })
        return pushView(box, size, now, inFrame(from), inFrame(to))
      })
    },
    /** All of it is seen again, as for another picture. */
    whole: () => {
      zoomed.current = false
      if (view.current) draw(wholeScale)
    },
    /** The picture has more px of its own than it had, or fewer: it stays as large on the screen. */
    resized: (before: Size) => {
      const [now, size, box] = [view.current, picture.current, frame.current?.getBoundingClientRect()]
      if (!now || !size || !box) return
      if (now.scale <= wholeScale(box, before) * NEARLY) {
        zoomed.current = false
        return draw(wholeScale)
      }
      const scale = (now.scale * before.width) / size.width
      view.current = { ...now, scale }
      draw(() => scale)
    },
    zoom: (by: number) => {
      const now = view.current
      if (!now) return
      draw((box, size) => {
        zoomed.current = now.scale * by > wholeScale(box, size) * 1.01
        return now.scale * by
      })
    },
  }
}
