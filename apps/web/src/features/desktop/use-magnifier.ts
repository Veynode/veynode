import { type RefObject, useEffect, useEffectEvent, useRef } from "react"

import { panned, pullOf, type Size, type View, zoomedAt } from "../../shell/pad/view"

/** After a tab was in the back, one step is not to be a leap. */
const MOST_MS = 50

/**
 * For a mouse, which points where it is: two fingers on a trackpad make the picture larger around it, and near an edge
 * of the frame it pulls in what is behind that. Fingers on a screen have `useView`. `show` draws it so, or without a view
 * all of it.
 */
export function useMagnifier({
  frame,
  picture,
  on,
  show,
}: {
  frame: RefObject<HTMLElement | null>
  picture: RefObject<Size | null>
  on: boolean
  show: (frame: Size, view: View | undefined) => void
}) {
  const view = useRef<View>(undefined)
  const pulling = useRef(0)
  const stop = () => {
    cancelAnimationFrame(pulling.current)
    pulling.current = 0
  }
  const set = (next: View | undefined) => {
    view.current = next
    if (frame.current) show(frame.current.getBoundingClientRect(), next)
  }
  const whole = () => {
    stop()
    if (view.current) set(undefined)
  }
  const end = useEffectEvent(whole)
  useEffect(() => {
    if (!on) return
    return () => end()
  }, [on])

  return {
    now: () => view.current,
    whole,
    /** The frame has another size. */
    fit: () => {
      const [box, size] = [frame.current?.getBoundingClientRect(), picture.current]
      if (box && size && view.current)
        set(zoomedAt(box, size, view.current, { x: box.width / 2, y: box.height / 2 }, 1))
    },
    /** Around the mouse. */
    zoom: (by: number, at: { clientX: number; clientY: number }) => {
      const [box, size] = [frame.current?.getBoundingClientRect(), picture.current]
      if (!on || !box || !size) return
      stop()
      set(zoomedAt(box, size, view.current, { x: at.clientX - box.x, y: at.clientY - box.y }, by))
    },
    /** The mouse is there now. `moved`: something else of the picture is under it. */
    pull: (at: { clientX: number; clientY: number }, moved: () => void) => {
      stop()
      if (!on || !view.current) return
      let last = performance.now()
      const step = () => {
        const [box, size] = [frame.current?.getBoundingClientRect(), picture.current]
        if (!box || !size || !view.current) return
        const now = performance.now()
        const ms = Math.min(now - last, MOST_MS)
        last = now
        const [x, y] = [pullOf(box.width, at.clientX - box.x), pullOf(box.height, at.clientY - box.y)]
        if (x === 0 && y === 0) return
        if (ms > 0) {
          const next = panned(box, size, view.current, { x: x * ms, y: y * ms })
          if (next.left === view.current.left && next.top === view.current.top) return
          set(next)
          moved()
        }
        pulling.current = requestAnimationFrame(step)
      }
      step()
    },
    stop,
  }
}
