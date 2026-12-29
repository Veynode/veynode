import { type RefObject, useEffect, useEffectEvent, useRef, useState } from "react"

import type { Place as Computer } from "../../data/nodes"
import { placeKey } from "../../data/nodes"
import type { Size } from "../../shell/pad/view"
import { tell } from "../../shell/tell"
import { type Files, goOnHolding, isHolding, isOverTaker, type Taker, takesAt } from "../bench/disk/held"
import { give, landOnScreen, saysOfScreen, screenKey, usePut } from "../bench/disk/transfer"
import { nameOf } from "../bench/disk/where"
import type { DesktopScreen } from "./screen"
import { pictureIn } from "./use-hands"
import type { Place } from "./wire"

/** So often a drag that leaves the picture is asked whether it has files: there it may only be about to begin. */
const AGAIN_MS = 400

const between = (value: number) => Math.max(0, Math.min(1, value))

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

  const placeOf = ({ x, y }: Place): Place | undefined => {
    const [el, of] = [canvas.current, size.current]
    if (!el || !of) return undefined
    const { left, top, width, height } = pictureIn(el, of)
    return { x: between((x - left) / width), y: between((y - top) / height) }
  }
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
    if (!drags || !at || !own) return
    const { from, paths, copies } = held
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

  // The one that lets go outside the window tells nobody of it.
  useEffect(() => {
    const over = () => void (mouse.current = undefined)
    window.addEventListener("pointerup", over, { capture: true })
    window.addEventListener("pointercancel", over, { capture: true })
    return () => {
      window.removeEventListener("pointerup", over, { capture: true })
      window.removeEventListener("pointercancel", over, { capture: true })
    }
  }, [])

  const onOutside = (e: PointerEvent, at: Place) => {
    mouse.current = e
    if (!drags || !screen.current || !isOverTaker(e.clientX, e.clientY)) return
    if (performance.now() - asked.current < AGAIN_MS) return
    asked.current = performance.now()
    screen.current.take(at).then(({ paths, folders }) => {
      // Let go meanwhile, they are where they were.
      if (paths.length === 0 || !mouse.current || isHolding()) return
      goOnHolding(mouse.current, { held: { from: placeKey(place), paths }, folders }, (held, target) => {
        if ("chat" in target) give(held, target.chat)
        else void put(held, target.spot, undefined)
      })
    }, tell)
  }
  return { onOutside }
}
