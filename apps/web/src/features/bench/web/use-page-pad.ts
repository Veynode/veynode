import { type RefObject, useEffect, useEffectEvent, useRef } from "react"

import { fingerEnds } from "../../../shell/finger-ends"
import { glide } from "../../../shell/pad/glide"
import { AGAIN_MS, reachOf, trackpad } from "../../../shell/pad/trackpad"
import type { Place, View } from "../../../shell/pad/view"
import type { LivePage } from "./page"

const NAMES: Record<number, { button: string; buttons: number }> = {
  1: { button: "left", buttons: 1 },
  3: { button: "right", buttons: 2 },
}
/** A finger on a button of the trackpad moves the pointer when it has gone so far. */
const STILL_PX = 6
/** A second click so near to the first one makes a double click, in px of the page. */
const NEAR_PX = 4
/** A tap so soon after one on the picture, and so near, is a double click: at the same place, however the finger shook. */
const TWICE_MS = 500
const TWICE_PX = 40

const between = (value: number) => Math.max(0, Math.min(1, value))

/**
 * Fingers on the picture of a page that is shown as on a computer, and on `pad` under it, are a trackpad: they move a
 * mouse there. While `pad` is there to be exact with, a tap on the picture clicks where the finger is, as on the screen
 * of a computer. A mouse of the person's own is for `use-remote-input.ts`. Returned is what scrolls there, by so many
 * px of a finger.
 */
export function usePagePad({
  page,
  canvas,
  pad,
  field,
  size,
  view,
  active,
  onDrag,
}: {
  page: LivePage
  canvas: RefObject<HTMLCanvasElement | null>
  pad: HTMLElement | null
  field: RefObject<HTMLTextAreaElement | null>
  /** Of the page, in its own px. */
  size: { width: number; height: number }
  view: { now: () => View | undefined; point: (at: Place) => void; zoom: (by: number) => void }
  active: boolean
  onDrag: (drags: boolean) => void
}): (x: number, y: number) => void {
  /** Where the pointer is on the page, also when that gets another size. */
  const place = useRef<Place>({ x: 0.5, y: 0.5 })
  const sizeNow = useEffectEvent(() => size)
  const scaleNow = useEffectEvent(() => view.now()?.scale ?? 1)
  const show = useEffectEvent(view.point)
  const zoom = useEffectEvent(view.zoom)
  const drag = useEffectEvent(onDrag)
  const scrolls = useRef<(x: number, y: number) => void>(undefined)

  useEffect(() => {
    const el = canvas.current
    if (!el || !active) return
    const at = ({ x, y } = place.current) => {
      const { width, height } = sizeNow()
      return { x: (x * (width - 1)) / page.zoom, y: (y * (height - 1)) / page.zoom }
    }
    /** What of the page is under a finger. The picture is as wide as the page, and may be of another height for a moment. */
    const under = (finger: Place): Place => {
      const { width, height } = sizeNow()
      const box = el.getBoundingClientRect()
      return {
        x: between((finger.x - box.left) / box.width),
        y: between((finger.y - box.top) / ((box.width * height) / width)),
      }
    }
    let held = 0
    let last = { x: 0, y: 0, at: -Infinity, times: 0 }

    const mouse = (type: string, more: object) =>
      page.tell("Input.dispatchMouseEvent", { type, ...at(), modifiers: page.pressed.bits(), ...more })
    /** What moves goes once for each picture: what came before it would not be seen. */
    let frame = 0
    let hasMoved = false
    let roll = { x: 0, y: 0 }
    const settle = () => {
      cancelAnimationFrame(frame)
      frame = 0
      if (hasMoved) mouse("mouseMoved", held ? NAMES[held]! : { button: "none", buttons: 0 })
      if (roll.x !== 0 || roll.y !== 0) mouse("mouseWheel", { deltaX: roll.x, deltaY: roll.y })
      hasMoved = false
      roll = { x: 0, y: 0 }
    }
    const soon = () => void (frame ||= requestAnimationFrame(settle))

    const press = (down: boolean, which: number) => {
      settle()
      const [now, here] = [performance.now(), at()]
      if (down) {
        // What is under a pointer that has not moved yet may be another page by now.
        mouse("mouseMoved", { button: "none", buttons: 0 })
        const isAgain = now - last.at < AGAIN_MS * 2 && Math.hypot(here.x - last.x, here.y - last.y) < NEAR_PX
        last = { ...here, at: now, times: isAgain && which === 1 ? last.times + 1 : 1 }
      }
      held = down ? which : 0
      const { button, buttons } = NAMES[which]!
      mouse(down ? "mousePressed" : "mouseReleased", {
        ...{ button, buttons: down ? buttons : 0 },
        clickCount: last.times,
      })
      if (!down) page.pressed.used()
    }
    const move = (x: number, y: number) => {
      const { width, height } = sizeNow()
      const scale = scaleNow()
      const { x: left, y: top } = place.current
      place.current = { x: between(left + x / scale / width), y: between(top + y / scale / height) }
      show(place.current)
      hasMoved = true
      soon()
    }
    const scroll = (x: number, y: number) => {
      const scale = scaleNow()
      roll = { x: roll.x + x / scale, y: roll.y + y / scale }
      soon()
    }
    scrolls.current = scroll
    const rolls = glide(scroll)
    /** When the finger moved, now and before, as the browser says it: moves that waited come all at once. */
    let movesAt = 0
    let movedAt = 0
    const reach = (x: number, y: number) => {
      const by = reachOf(Math.hypot(x, y), movesAt - movedAt)
      movedAt = movesAt
      move(x * by, y * by)
    }
    /** Where the first finger came down, if on the picture while there is a trackpad to be exact with. */
    let touched: Place | undefined
    let tapped: (Place & { at: number }) | undefined
    const isSecond = () =>
      touched !== undefined &&
      tapped !== undefined &&
      performance.now() - tapped.at < TWICE_MS &&
      Math.hypot(touched.x - tapped.x, touched.y - tapped.y) < TWICE_PX
    /** What the finger did is a click for the page, and not only for the browser here. */
    let clicks = false
    const fingers = trackpad({
      move: reach,
      scroll: rolls.by,
      zoom,
      click: (which) => {
        if (touched && !isSecond()) {
          place.current = under(touched)
          show(place.current)
        }
        tapped = touched && { ...touched, at: performance.now() }
        clicks = true
        press(true, which)
        press(false, which)
      },
      hold: (down) => {
        press(down, 1)
        drag(down)
      },
    })
    /** Fingers on the buttons of the trackpad, which hold them while another one moves, or they do. */
    const onButtons = new Map<number, { zone: HTMLElement; which: number; x: number; y: number; moves: boolean }>()
    const leaveButton = (id: number) => {
      const one = onButtons.get(id)
      if (!one) return false
      onButtons.delete(id)
      delete one.zone.dataset.held
      press(false, one.which)
      if (one.which === 1) drag(false)
      return true
    }
    const surfaces = pad ? [el, pad] : [el]
    const ends = fingerEnds(surfaces, (id, cancelled) => {
      if (leaveButton(id)) return
      fingers.up(id, cancelled)
      rolls.leave()
    })
    /** Whether the click will be on something to write in, as far as the page has said so. */
    let willWrite = false
    /** The keyboard came before the page had said that of just this place. */
    let isGuess = false
    let isRight = false
    let most = 0
    const isMine = (e: PointerEvent) => e.pointerType === "touch" || e.currentTarget === pad

    const down = (e: PointerEvent) => {
      if (!isMine(e) || !(e.currentTarget instanceof HTMLElement) || !(e.target instanceof Element)) return
      e.currentTarget.setPointerCapture(e.pointerId)
      ends.down(e)
      rolls.stop()
      movedAt = e.timeStamp
      const zone = e.target.closest<HTMLElement>("[data-button]")
      most = e.isPrimary ? 1 : most + 1
      isRight = zone?.dataset.button === "3"
      if (e.isPrimary) {
        touched = e.currentTarget === el && pad?.checkVisibility() ? { x: e.clientX, y: e.clientY } : undefined
        const aim = at(touched && !isSecond() ? under(touched) : undefined)
        willWrite = page.fieldIn(aim) !== undefined
        isGuess = false
        clicks = zone !== null
        page.clickedAt = undefined
        page.touched()
        void page.isFieldAt(aim).then(
          (is) => {
            willWrite = is
            if (!is && isGuess) field.current?.blur()
            isGuess = false
          },
          () => {},
        )
      }
      if (!zone) return fingers.down(e.pointerId, { x: e.clientX, y: e.clientY })
      const which = Number(zone.dataset.button)
      onButtons.set(e.pointerId, { zone, which, x: e.clientX, y: e.clientY, moves: false })
      zone.dataset.held = ""
      press(true, which)
      if (which === 1) drag(true)
    }
    const moves = (e: PointerEvent) => {
      if (!isMine(e)) return
      movesAt = e.timeStamp
      const one = onButtons.get(e.pointerId)
      if (!one) return fingers.move(e.pointerId, { x: e.clientX, y: e.clientY })
      const [x, y] = [e.clientX - one.x, e.clientY - one.y]
      if (!one.moves && Math.hypot(x, y) < STILL_PX) return
      Object.assign(one, { x: e.clientX, y: e.clientY, moves: true })
      reach(x, y)
    }
    // In the tap itself, or iOS shows no keyboard. Once it is there, the fields for a sign-in can take it over.
    const click = () => {
      if (isRight || most > 1 || !clicks) return
      if (willWrite && document.activeElement !== field.current) {
        isGuess = true
        field.current?.focus({ preventScroll: true })
      }
      page.tapped()
    }
    const menu = (e: Event) => e.preventDefault()
    for (const surface of surfaces) {
      surface.addEventListener("pointerdown", down)
      surface.addEventListener("pointermove", moves)
      surface.addEventListener("click", click)
      surface.addEventListener("contextmenu", menu)
      // After a finger's tap: it would take the focus from the field, and with it the keyboard.
      surface.addEventListener("mousedown", menu)
    }
    return () => {
      scrolls.current = undefined
      rolls.stop()
      fingers.end()
      for (const id of [...onButtons.keys()]) leaveButton(id)
      ends.end()
      cancelAnimationFrame(frame)
      for (const surface of surfaces) {
        surface.removeEventListener("pointerdown", down)
        surface.removeEventListener("pointermove", moves)
        surface.removeEventListener("click", click)
        surface.removeEventListener("contextmenu", menu)
        surface.removeEventListener("mousedown", menu)
      }
    }
  }, [page, canvas, pad, field, active])

  return (x, y) => scrolls.current?.(x, y)
}
