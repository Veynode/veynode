import { type RefObject, useEffect, useEffectEvent, useRef, useState } from "react"

import type { Place as Computer } from "../../data/nodes"
import { placeKey } from "../../data/nodes"
import type { Size } from "../../shell/pad/view"
import { tell } from "../../shell/tell"
import { type Files, goOnHolding, isHolding, isOverTaker, type Taker, takesAt } from "../bench/disk/held"
import { give, landOnScreen, saysOfScreen, screenKey, usePut } from "../bench/disk/transfer"
import { nameOf, OUTSIDE } from "../bench/disk/where"
import type { DesktopScreen } from "./screen"
import { placeOn } from "./use-hands"
import type { Place } from "./wire"

/** So often a drag that leaves the picture is asked whether it has files: there it may only be about to begin. */
const AGAIN_MS = 400

type Drag = { key: string; screen: DesktopScreen; at: Place; begun: Promise<boolean>; isLifted: boolean }

/**
 * Files that are dragged onto the picture of a screen, and out of it. `drags`: that computer can have them in its apps.
 * Then they are dragged there too from the moment they are over the picture, so its apps show where they would go.
 */
export function useFiles({
  place,
  frame,
  canvas,
  size,
  screen,
  drags,
}: {
  place: Computer
  frame: RefObject<HTMLElement | null>
  canvas: RefObject<HTMLCanvasElement | null>
  size: RefObject<Size | null>
  screen: RefObject<DesktopScreen | undefined>
  drags: boolean
}): { onOutside: (mouse: PointerEvent, at: Place) => void } {
  const put = usePut()
  /** What follows the pointer there now. */
  const drag = useRef<Drag>(undefined)
  /** One after the other: the computer has one pointer. */
  const last = useRef<Promise<unknown>>(Promise.resolve())
  /** The last word from the mouse, while it is asked what it drags. */
  const mouse = useRef<PointerEvent>(undefined)
  const asked = useRef(Number.NEGATIVE_INFINITY)
  const again = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** Where it left the picture. */
  const left = useRef<Place>({ x: 0, y: 0 })

  const placeOf = (point: Place): Place | undefined =>
    canvas.current && size.current ? placeOn(canvas.current, size.current, point, true) : undefined
  const says = useEffectEvent(({ held }: Files) => {
    const said = saysOfScreen(held, place, drags)
    return said && { ...said, isDrawn: drag.current?.isLifted === true }
  })
  const leave = useEffectEvent(() => {
    const one = drag.current
    if (!one) return
    drag.current = undefined
    // What fails then has ended there too.
    last.current = one.begun.then(() => one.screen.letGo()).catch(() => {})
  })
  const over = useEffectEvent(({ held, folders }: Files, point: Place) => {
    const [at, own] = [placeOf(point), screen.current]
    const { from, paths, copies, bag } = held
    // From outside they have no names before they are let go, and an app is told those from the start.
    if (!drags || !at || !own || (from === OUTSIDE && !bag)) return
    const isOwn = from === placeKey(place)
    const key = JSON.stringify([paths, isOwn && copies])
    const now = drag.current
    if (now && now.key === key && now.screen === own) {
      if (now.isLifted && (now.at.x !== at.x || now.at.y !== at.y)) own.send({ type: "move", at })
      now.at = at
      return
    }
    leave()
    const files = isOwn
      ? { paths, ...(copies && { copies }) }
      : {
          names: paths.map((path) => ({
            name: nameOf(path),
            ...(folders.includes(path) && { folder: true as const }),
          })),
        }
    const next: Drag = { key, screen: own, at, isLifted: false, begun: Promise.resolve(false) }
    next.begun = last.current
      .then(() => own.carry(files, next.at))
      .catch(() => false)
      .then((isLifted) => {
        next.isLifted = isLifted
        // It went on meanwhile.
        if (isLifted) own.send({ type: "move", at: next.at })
        return isLifted
      })
    drag.current = next
  })
  const land = useEffectEvent((files: Files, point: Place) => {
    const { held } = files
    const toDownloads = () => void put(held, { on: placeKey(place), path: "" }, screenKey(place))
    over(files, point)
    const one = drag.current
    if (!one) return toDownloads()
    drag.current = undefined
    landOnScreen(
      held,
      place,
      async (copy) => {
        const landed = one.begun.then(() => one.screen.letGo(one.at, copy))
        last.current = landed.catch(() => {})
        return await landed
      },
      toDownloads,
    ).catch(tell)
  })
  const [taker] = useState<Taker>(() => ({
    says: (files) => says(files),
    over: (files, at) => over(files, at),
    leave: () => leave(),
    land: (files, at) => land(files, at),
  }))
  useEffect(() => {
    takesAt(frame.current, taker)
  })

  useEffect(() => {
    const over = () => {
      mouse.current = undefined
      clearTimeout(again.current)
    }
    const move = (e: PointerEvent) => {
      // Let go outside the window, it says so only when it is back.
      if (e.buttons === 0) over()
      else if (mouse.current) mouse.current = e
    }
    window.addEventListener("pointermove", move, { capture: true })
    window.addEventListener("pointerup", over, { capture: true })
    window.addEventListener("pointercancel", over, { capture: true })
    return () => {
      over()
      window.removeEventListener("pointermove", move, { capture: true })
      window.removeEventListener("pointerup", over, { capture: true })
      window.removeEventListener("pointercancel", over, { capture: true })
    }
  }, [])

  const onOutside = (e: PointerEvent, at: Place) => {
    mouse.current = e
    left.current = at
    ask()
  }
  /** Goes on while the mouse rests, as over a tab that is to open: that computer may lift them only after it was asked. */
  const ask = () => {
    const [now, own] = [mouse.current, screen.current]
    if (!drags || !now || !own || isHolding() || !isOverTaker(now.clientX, now.clientY)) return
    // It went back onto the picture.
    if (frame.current?.contains(document.elementFromPoint(now.clientX, now.clientY))) return
    if (performance.now() - asked.current < AGAIN_MS) return
    asked.current = performance.now()
    clearTimeout(again.current)
    own.take(left.current).then(({ paths, folders }) => {
      // Let go meanwhile, they are where they were.
      if (!mouse.current || isHolding()) return
      if (paths.length === 0) {
        clearTimeout(again.current)
        again.current = setTimeout(ask, AGAIN_MS)
        return
      }
      goOnHolding(
        mouse.current,
        { held: { from: placeKey(place), paths }, folders, tab: screenKey(place) },
        (held, target) => {
          if ("chat" in target) give(held, target.chat)
          else void put(held, target.spot, undefined)
        },
      )
    }, tell)
  }
  return { onOutside }
}
