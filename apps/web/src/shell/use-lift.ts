import { type DragControls, useDragControls } from "@veynode/ui"
import {
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  type TouchEvent,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react"

/** How long a finger rests on it to lift it; before that it scrolls the list. */
const LIFT = 250
/** How far it may tremble, before and after. */
export const SLOP = 8

type Options = {
  /** Which way its list goes. `both`: a grid. */
  axis: "x" | "y" | "both"
  /** What it cannot be dragged out of. */
  within: RefObject<HTMLElement | null>
  onLift?: () => void
  /** Whether it is to be kept: not after Escape, or once its menu came. */
  onDrop: (keep: boolean) => void
}

/**
 * A row or a tab that can be dragged: with a mouse at once, with a finger after a rest. `item` is for the
 * `Reorder.Item` that moves, `handle` for the part that is pressed. Whatever scrolls the list keeps still while
 * something in it is `data-lifted`.
 *
 * A long press is also how a finger asks for the menu. It comes while the finger is still down, unless that has set off
 * with the row by then, or as soon as it lets go of a lifted one: what was lifted is never opened as by a tap.
 */
export function useLift({ axis, within, onLift, onDrop }: Options) {
  const controls: DragControls = useDragControls()
  /** A finger that has not moved yet: how it came down, and whether it was there long enough to lift the row. */
  const press = useRef<{ down: globalThis.PointerEvent; timer: number; isLifted: boolean } | undefined>(undefined)
  const isTouched = useRef(false)
  const pressed = useRef<{ by: Element; pointer: number } | undefined>(undefined)
  /** Its menu came with this press. */
  const opened = useRef(false)
  const kept = useRef(true)
  const dragged = useRef(false)
  const [up, setUp] = useState(false)
  /**
   * It can be dragged only while it is pressed. One that can always be is measured whenever it renders, whatever its
   * `layoutDependency` says, and as its page slides back it would glide on its own.
   */
  const [canDrag, setCanDrag] = useState(false)

  const letGo = () => {
    clearTimeout(press.current?.timer)
    press.current = undefined
    setUp(false)
  }
  const cancel = () => {
    kept.current = false
    controls.stop()
    controls.cancel()
    letGo()
    setCanDrag(false)
  }
  /** Its menu is asked for. False: not now, as the finger moves, or has it already. */
  const onMenu = () => {
    if (isTouched.current) {
      if (!press.current?.isLifted) return false
      // It stays lifted until the finger goes, so that the list does not scroll under the menu.
      press.current = undefined
    } else cancel()
    opened.current = true
    return true
  }

  const giveUp = useEffectEvent(cancel)
  useEffect(() => {
    if (!up) return
    // Before what has the focus: a terminal would take it for its own.
    const escape = (e: KeyboardEvent) => {
      // Its menu goes first.
      if (e.key !== "Escape" || opened.current) return
      // Prevented too: Chrome would take it for Back.
      e.preventDefault()
      e.stopPropagation()
      giveUp()
    }
    // The only finger there is has just come down: nobody told that the one before had gone.
    const touched = ({ touches }: globalThis.TouchEvent) => touches.length === 1 && giveUp()
    window.addEventListener("keydown", escape, { capture: true })
    window.addEventListener("touchstart", touched, { capture: true, passive: true })
    return () => {
      window.removeEventListener("keydown", escape, { capture: true })
      window.removeEventListener("touchstart", touched, { capture: true })
    }
  }, [up])
  useEffect(() => {
    if (!canDrag) return
    // It may be let go beside the row. One that was dragged says so itself, once it has set off for its place.
    const release = () => dragged.current || setCanDrag(false)
    window.addEventListener("pointerup", release)
    window.addEventListener("pointercancel", release)
    return () => {
      window.removeEventListener("pointerup", release)
      window.removeEventListener("pointercancel", release)
    }
  }, [canDrag])
  // Motion goes on with a row that is taken away, and iOS tells nobody but that row that the finger has gone.
  useLayoutEffect(
    () => () => {
      clearTimeout(press.current?.timer)
      kept.current = false
      controls.stop()
    },
    [controls],
  )

  return {
    up,
    onMenu,
    item: {
      drag: canDrag && (axis === "both" || axis),
      // With one Motion watches the size of the list for each row, and as that changes takes a row that glides off its way
      // for a frame.
      dragConstraints: canDrag && within,
      dragListener: false,
      dragControls: controls,
      dragElastic: 0,
      dragMomentum: false,
      onDragStart: () => {
        dragged.current = true
        // Or an App it is dragged over would have the pointer. Not from the press on: a click would miss its link.
        const { by, pointer } = pressed.current ?? {}
        if (by?.isConnected && pointer !== undefined) by.setPointerCapture(pointer)
        setUp(true)
        onLift?.()
      },
      onDragEnd: () => {
        letGo()
        setCanDrag(false)
        // Also of one that was cancelled, and only here: Motion tells of its start and its last move a frame late, and what
        // had been dropped before that would be dragged on for good.
        onDrop(kept.current)
      },
    },
    handle: {
      "data-lifted": up || undefined,
      onPointerDown: (e: PointerEvent) => {
        // A second finger changes nothing of what the first one does.
        if (!e.isPrimary) return
        dragged.current = false
        opened.current = false
        isTouched.current = false
        if (e.button !== 0 || (e.target as Element).closest("input, [data-close]")) return
        kept.current = true
        setCanDrag(true)
        pressed.current = { by: e.currentTarget, pointer: e.pointerId }
        // A pen scrolls as a finger does, and rests to lift.
        if (e.pointerType === "mouse") return controls.start(e)
        isTouched.current = true
        const timer = window.setTimeout(() => {
          press.current!.isLifted = true
          setUp(true)
          // To be felt, where the device can.
          navigator.vibrate?.(10)
        }, LIFT)
        press.current = { down: e.nativeEvent, timer, isLifted: false }
      },
      // A finger that moves before the row is lifted scrolls the list.
      onPointerMove: (e: PointerEvent) => {
        if (!press.current || !e.isPrimary) return
        const { down, isLifted } = press.current
        const right = Math.abs(e.clientX - down.clientX)
        const along = Math.abs(e.clientY - down.clientY)
        if (Math.hypot(right, along) <= SLOP) return
        // A row of a list only goes up and down: sideways it is swiped.
        if (!isLifted || (axis === "y" && right >= along)) return letGo()
        press.current = undefined
        // As if from where the finger came down, so that the row is under it.
        controls.start(down)
      },
      onPointerUp: (e: PointerEvent) => {
        if (!e.isPrimary) return
        const asks = press.current?.isLifted
        isTouched.current = false
        letGo()
        if (!asks) return
        const { clientX, clientY } = e
        e.currentTarget.dispatchEvent(
          new window.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX, clientY }),
        )
      },
      // The finger that opened the menu does not tap as well.
      onTouchEnd: (e: TouchEvent) => opened.current && e.preventDefault(),
      onPointerCancel: () => {
        isTouched.current = false
        cancel()
      },
      // What was dragged is not opened as well.
      onClickCapture: (e: MouseEvent) => {
        if (!dragged.current || e.detail === 0) return
        e.preventDefault()
        e.stopPropagation()
      },
    },
  }
}
