import type { DesktopSystem } from "@veynode/protocol"
import { type RefObject, useEffect, useEffectEvent, useRef, useState } from "react"

import { isHolding, isOutside, isOverTaker } from "../bench/disk/held"
import { fingerEnds } from "../../shell/finger-ends"
import { glide, glideAlone } from "../../shell/pad/glide"
import { touch } from "../../shell/pad/touch"
import { reachOf, trackpad, type Way } from "../../shell/pad/trackpad"
import { type Size, wholeScale } from "../../shell/pad/view"
import { isMac } from "../../shell/shortcuts"
import { hasMouse } from "../../shell/keys-free"
import { isIos } from "../../shell/install"
import { fillField, keepsKeyboardAway, softKeyOf } from "../../shell/soft-keyboard"
import { isModifier, LostKeys, Modifiers } from "./lost-keys"
import { codesOf } from "./shortcuts"
import type { useMagnifier } from "./use-magnifier"
import {
  codeOf,
  type Input,
  KEYS,
  keyThere,
  isWheel,
  letterOf,
  MOST_NOTCHES,
  notchesOf,
  type Place,
  slideOf,
  tellsOf,
} from "./wire"

/** A finger on a button of the trackpad moves the pointer when it has gone so far. */
const STILL_PX = 6
/** A tap so soon after one on the picture, and so near, is a double click: at the same place, however the finger shook. */
const TWICE_MS = 500
const TWICE_PX = 40
/** The same where fingers point at all of the picture: what is beside it there is nearer. */
const TWICE_POINTED_PX = 20

/** So long a browser may take to give what is pasted. Some keys that paste there do not do so here. */
const PASTE_MS = 150
/** What two fingers on a trackpad say, as how much larger that is. */
const PINCH = 0.01

/** A key that is held repeats so often, as on a keyboard. */
const REPEAT_MS = 80

/** So many px of a wheel, which a pinch on a trackpad can come as, make the picture about three times as large. */
const PINCH_PX = 100
/** The same of one that is turned while Control is down, which goes further. */
const TURN_PX = 300
/** What comes so soon after a turn of the wheel belongs to it, also when Control is up by then. */
const TURN_MS = 100

const pressed: Record<number, number> = { 0: 1, 1: 2, 2: 3 }
/**
 * What a Mac does when three fingers go there on its own trackpad, as the arrow that does it with Control: all windows,
 * those of the app, and the space on the other side, which they pull in.
 */
const SWIPES: Record<Way, string> = { up: "ArrowUp", down: "ArrowDown", left: "ArrowRight", right: "ArrowLeft" }
/** The same on Windows, where three fingers drag. Nothing there is only for the windows of one app. */
const SLIDES_ON_WINDOWS: Partial<Record<Way, string>> = { up: "Win+Tab", left: "Win+Ctrl+→", right: "Win+Ctrl+←" }
const between = (value: number) => Math.max(0, Math.min(1, value))

/** Where the picture is in the canvas's box, which it does not fill. */
function pictureIn(canvas: HTMLCanvasElement, size: Size) {
  const box = canvas.getBoundingClientRect()
  const scale = wholeScale(box, size)
  const [width, height] = [size.width * scale, size.height * scale]
  return { left: box.left + (box.width - width) / 2, top: box.top + (box.height - height) / 2, width, height }
}

/** What is dragged out of the picture at its top stays here, as a part of its height: below the menu bar of any Mac. */
const BELOW_TOP = 0.05

/**
 * Where the mouse is on the picture, or the nearest place on it. `drags`: files on a Mac, as far as anybody can tell.
 * Held on its menu bar they would open Mission Control, and the way to the tabs of this page goes over that edge.
 */
export function placeOn(canvas: HTMLCanvasElement, size: Size, mouse: Place, drags: boolean): Place {
  const { left, top, width, height } = pictureIn(canvas, size)
  const y = between((mouse.y - top) / height)
  return { x: between((mouse.x - left) / width), y: drags && mouse.y < top ? BELOW_TOP : y }
}

/** Of the pictures: `opening` is before the first one, and `paused` before the first one after an end that nobody wanted. */
export type Stream = "opening" | "live" | "paused"

/**
 * The person's mouse, fingers and keys on the picture of a screen. A mouse points where it is. Fingers use the picture
 * as a trackpad, and `pad` where there is one: then a tap on the picture clicks where the finger is. On a Mac three of
 * them do what they do on its own, and do not drag. `points`: fingers point at the picture itself, and `onLook` is what
 * two of them do with it, or a wheel with Control. `holdDrags`: on a
 * trackpad a finger that has stayed drags. `onMouse`: a mouse is on the picture, or a finger again, and `onPush` is where
 * it goes. `size`: of the picture. `onPoint`: where the pointer is now. `onDrag`: a finger holds the
 * button, or lets it go. `onLeave`: the keys are to be this page's again. What it returns is for what
 * is on the page: `onOutside`: a mouse that is down on the picture has left it. `hold` keeps a key down until the next key or click, which it is for, `press` presses some together,
 * `keepDown` has them down until what it returns is called, as a finger on a real key does, and `roll` scrolls by px, as a finger does. `stream`: only a live one tells the computer.
 */
export function useHands({
  canvas,
  size,
  pad,
  field,
  active,
  points,
  holdDrags,
  stream,
  system,
  swaps,
  shares,
  magnifier,
  send: sendNow,
  onCopy,
  onPaste,
  onPoint,
  onZoom,
  onLook,
  onMouse,
  onPush,
  onDrag,
  onLeave,
  onOutside,
  isWhole,
}: {
  canvas: RefObject<HTMLCanvasElement | null>
  size: RefObject<Size | null>
  pad: HTMLElement | null
  field: RefObject<HTMLTextAreaElement | null>
  active: boolean
  points: boolean
  holdDrags: boolean
  stream: Stream
  system: DesktopSystem
  /** The left Ctrl is ⌘ on a Mac. */
  swaps: boolean
  /** What is copied on one computer can be pasted on the other. */
  shares: boolean
  /** Of a mouse. `zooms`: two fingers on its trackpad do that, and do not scroll. */
  magnifier: Pick<ReturnType<typeof useMagnifier>, "zoom" | "pull" | "stop"> & { zooms: boolean }
  send: (input: Input) => void
  /** The keys that copy were pressed. */
  onCopy: () => void
  /**
   * This text is to be pasted there. The keys for that, and all after them, wait until it is there; they are not pressed
   * if this fails. `other`: says what the clipboard here has where that is no text.
   */
  onPaste: (text: string, other: string) => Promise<void>
  /** `stays`: a mouse, or a finger on the picture, is there already, and the picture is not to follow. */
  onPoint: (at: Place, stays: boolean) => void
  onZoom: (by: number) => void
  onLook: (x: number, y: number, by: number, middle: Place) => void
  onMouse: (is: boolean) => void
  onPush: (from: Place, to: Place) => void
  onDrag: (drags: boolean) => void
  onLeave: () => void
  onOutside: (mouse: PointerEvent, at: Place) => void
  /** All of the picture is seen. Then fingers on it have nothing to look for: one changes the space, two scroll. */
  isWhole: () => boolean
}): {
  held: readonly string[]
  hold: (code: string) => void
  press: (codes: readonly string[]) => void
  keepDown: (codes: readonly string[]) => () => void
  roll: (x: number, y: number) => void
} {
  const at = useRef<Place>({ x: 0.5, y: 0.5 })
  /** What was scrolled and is not a notch yet. */
  const rest = useRef({ x: 0, y: 0 })
  const capsLock = useRef(false)
  const live = stream === "live"
  /** What the fingers have left goes on scrolling, until this. */
  const settle = useRef<() => void>(undefined)
  const [lost] = useState(() => new LostKeys())
  const [modifiers] = useState(() => new Modifiers())
  const [held, setHeld] = useState<readonly string[]>([])
  /** The same, for what comes before the page is drawn again. */
  const holding = useRef<readonly string[]>([])
  const keep = (codes: readonly string[]) => {
    holding.current = codes
    setHeld(codes)
  }
  /** Under a finger, each with what repeats it. */
  const [under, setUnder] = useState<readonly (readonly string[])[]>([])
  const fingersOn = useRef(new Map<readonly string[], ReturnType<typeof setInterval> | undefined>())
  const showUnder = () => setUnder([...fingersOn.current.keys()])
  /** What is told once a text is there. */
  const later = useRef<Input[]>(undefined)
  const send = (input: Input) => {
    // Else Control, or a shortcut with it, would make what is there larger with what is left of the swipe.
    if (input.type === "key" && input.down) settle.current?.()
    if (later.current && input.type !== "move") later.current.push(input)
    else sendNow(input)
  }
  const key = (code: string, down: boolean) => send({ type: "key", down, key: KEYS[code]! })
  const letGo = () => {
    if (holding.current.length === 0) return
    for (const code of holding.current) key(code, false)
    keep([])
  }
  const strike = (codes: readonly string[]) => {
    for (const code of codes) key(code, true)
    for (const code of codes.toReversed()) key(code, false)
    letGo()
  }
  /** The word that an input method still makes goes before a key of the row that comes after it. */
  const finishWord = useRef<() => void>(undefined)
  const press = (codes: readonly string[]) => {
    finishWord.current?.()
    if (lost.counts(live)) strike(codes)
  }
  const hold = (code: string) => {
    if (!lost.counts(live)) return
    const isHeld = holding.current.includes(code)
    key(code, !isHeld)
    keep(isHeld ? holding.current.filter((one) => one !== code) : [...holding.current, code])
  }
  const keepDown = (codes: readonly string[]) => {
    const last = codes.at(-1)
    if (last === undefined || !lost.counts(live)) return () => {}
    finishWord.current?.()
    // From now on they are the finger's.
    keep(holding.current.filter((code) => !codes.includes(code)))
    for (const code of codes) key(code, true)
    const own = [...codes]
    const again = () => {
      for (const down of tellsOf({ repeat: true, metaKey: false }, false, system)) key(last, down)
    }
    fingersOn.current.set(own, isModifier(last) ? undefined : setInterval(again, REPEAT_MS))
    showUnder()
    return () => {
      // The computer may have let go of all by then.
      if (!fingersOn.current.has(own)) return
      clearInterval(fingersOn.current.get(own))
      fingersOn.current.delete(own)
      showUnder()
      for (const code of own.toReversed()) key(code, false)
      if (!isModifier(last)) letGo()
    }
  }
  const type = (text: string) => {
    if (!lost.counts(live)) return
    // As a key and not as a character: only a key goes together with the ones that are held.
    const isHeld = holding.current.length > 0 || [...fingersOn.current.keys()].flat().some(isModifier)
    const code = isHeld ? codeOf(text) : undefined
    if (code) return press([code])
    letGo()
    for (const character of text) send({ type: "text", character: character.codePointAt(0)! })
  }
  const release = () => {
    send({ type: "release" })
    modifiers.released()
    if (holding.current.length > 0) keep([])
    if (fingersOn.current.size === 0) return
    for (const timer of fingersOn.current.values()) clearInterval(timer)
    fingersOn.current.clear()
    showUnder()
  }
  /** Presses these there, once the text is there that they paste. */
  const paste = async (text: string, other: string, codes: readonly string[]) => {
    const pressAnew = () => {
      // The person may hold them still or not: the computer hears of those that are down with the next key.
      release()
      strike(codes)
    }
    // Another one is still on its way, and this waits behind it.
    if (later.current) return pressAnew()
    const waiting: Input[] = []
    later.current = waiting
    const isThere = await onPaste(text, other).then(
      () => true,
      () => false,
    )
    // The stream has ended meanwhile.
    if (later.current !== waiting) return
    later.current = undefined
    if (isThere) pressAnew()
    for (const input of waiting) sendNow(input)
  }
  const scrollBy = (x: number, y: number, notch: number) => {
    for (const [axis, by] of [["x", x] as const, ["y", y] as const]) {
      rest.current[axis] += by / notch
      const notches = Math.trunc(rest.current[axis])
      rest.current[axis] -= notches
      for (let left = Math.abs(notches); left > 0; left -= MOST_NOTCHES) {
        const some = Math.sign(notches) * Math.min(left, MOST_NOTCHES)
        send({ type: "wheel", sideways: axis === "x", notches: some, at: at.current })
      }
    }
  }
  const roll = (x: number, y: number) => scrollBy(x, y, slideOf(system))

  const there = (code: string) => keyThere(code, isMac(), system, swaps)
  const thereNow = useEffectEvent(there)
  const letter = useEffectEvent((e: KeyboardEvent) =>
    letterOf(e, isMac(), system, swaps, (code) => modifiers.has(code)),
  )
  const copies = useEffectEvent(onCopy)
  const pastes = useEffectEvent(() => shares)
  const tellPaste = useEffectEvent(paste)
  const pinch = useEffectEvent((e: WheelEvent) => {
    // With the key itself it is for the computer. Where a finger is the first pointer, `wheel` has its own way with it.
    const isPinch = e.ctrlKey && !modifiers.hasControl()
    if (!isPinch || !magnifier.zooms || !matchMedia("(pointer: fine)").matches) return false
    magnifier.zoom(Math.exp(-e.deltaY * PINCH), e)
    return true
  })
  const pull = useEffectEvent((e: PointerEvent, moved: () => void) => magnifier.pull(e, moved))
  const stopPull = useEffectEvent(() => magnifier.stop())

  const tell = useEffectEvent(send)
  const tellKeys = useEffectEvent(press)
  /** As with the pointer, nothing typed before it has to be whole. */
  const tellSwipe = useEffectEvent((way: Way) => strike(["ControlLeft", SWIPES[way]]))
  const tellSlide = useEffectEvent((way: Way) => {
    if (system === "mac") return tellSwipe(way)
    const keys = SLIDES_ON_WINDOWS[way]
    if (keys !== undefined) strike(codesOf(keys))
  })
  const slides = useEffectEvent(() => system !== "linux" && isWhole())
  const scroll = useEffectEvent(scrollBy)
  const tellText = useEffectEvent(type)
  const used = useEffectEvent(letGo)
  const releaseAll = useEffectEvent(release)
  const hears = useEffectEvent(() => lost.hears(live))
  const counts = useEffectEvent(() => lost.counts(live))
  /** Before a key or a click that goes together with them. */
  const tellModifiers = useEffectEvent((e: KeyboardEvent | MouseEvent) => {
    if (live) for (const code of modifiers.missing(e)) key(there(code), true)
  })
  const zoom = useEffectEvent(onZoom)
  const look = useEffectEvent(onLook)
  const seesAll = useEffectEvent(isWhole)
  const mouse = useEffectEvent(onMouse)
  const push = useEffectEvent(onPush)
  const drag = useEffectEvent(onDrag)
  const leave = useEffectEvent(onLeave)
  const outside = useEffectEvent(onOutside)
  const point = useEffectEvent((place: Place, stays = false) => {
    at.current = { x: between(place.x), y: between(place.y) }
    onPoint(at.current, stays)
  })

  useEffect(() => {
    if (stream === "paused") lost.pause()
    if (stream !== "live") return
    return () => {
      // The computer has let go of all keys, and its Caps Lock is off at the start of each stream.
      capsLock.current = false
      later.current = undefined
      releaseAll()
    }
  }, [stream, lost])

  useEffect(() => {
    const el = canvas.current
    if (!el || !active) return
    point(at.current, points)

    const follow = (e: Pick<PointerEvent, "clientX" | "clientY">, stays = false) => {
      if (!size.current) return
      // A menu, a window or a selection that only slips over the edge stays at it.
      const drags =
        system === "mac" &&
        clicked === 1 &&
        isFromBelow &&
        (isOutside(e) || isOverTaker(e.clientX, e.clientY, el.closest("[data-takes]")))
      point(placeOn(el, size.current, { x: e.clientX, y: e.clientY }, drags), stays)
    }
    const isIn = (e: Pick<PointerEvent, "clientX" | "clientY">) => {
      // Of the frame: the canvas is larger than that while the picture is zoomed.
      const box = (el.closest("[data-takes]") ?? el).getBoundingClientRect()
      return e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom
    }
    const button = (down: boolean, button: number) => {
      tell({ type: "button", down, button, at: at.current })
      if (!down) used()
    }
    const click = (which: number) => {
      button(true, which)
      button(false, which)
    }
    /** Where the first finger came down, if on the picture while there is a trackpad to be exact with. */
    let touched: { x: number; y: number } | undefined
    let tapped: { x: number; y: number; at: number } | undefined
    const tap = (which: number) => {
      const again =
        touched &&
        tapped &&
        performance.now() - tapped.at < TWICE_MS &&
        Math.hypot(touched.x - tapped.x, touched.y - tapped.y) < (points ? TWICE_POINTED_PX : TWICE_PX)
      if (touched && !again) follow({ clientX: touched.x, clientY: touched.y }, points)
      tapped = touched && { ...touched, at: performance.now() }
      click(which)
    }
    const rolls = glide((x, y) => scroll(x, y, slideOf(system)))
    const movePointer = (x: number, y: number, reach: number) => {
      if (!size.current) return
      const picture = pictureIn(el, size.current)
      point({ x: at.current.x + (x * reach) / picture.width, y: at.current.y + (y * reach) / picture.height })
      tell({ type: "move", at: at.current })
    }
    /**
     * When the finger moved, now and before, as the browser says it: moves that waited while a picture was drawn come
     * all at once, and would count as fast ones.
     */
    let movesAt = 0
    let movedAt = 0
    const onTrackpad = {
      move: (x: number, y: number) => {
        movePointer(x, y, reachOf(Math.hypot(x, y), movesAt - movedAt))
        movedAt = movesAt
      },
      scroll: rolls.by,
      zoom,
      click: tap,
      hold: (down: boolean) => {
        button(down, 1)
        drag(down)
      },
      stay: holdDrags ? drag : undefined,
      swipe: system === "mac" ? (way: Way) => tellSwipe(way) : undefined,
      slide: (way: Way) => tellSlide(way),
      // The trackpad under the picture is there to move the pointer.
      slides: () => touched !== undefined && slides(),
    }
    const fingers = trackpad(onTrackpad)
    const pointAt = ({ x, y }: Place) => {
      follow({ clientX: x, clientY: y }, true)
      tell({ type: "move", at: at.current })
    }
    let isDragging = false
    const onPicture = touch({
      click: (which, at) => {
        touched = at
        tap(which)
      },
      // Two scroll only where there is nowhere to move the picture.
      over: (at, two) => {
        if (!two || seesAll()) pointAt(at)
      },
      scroll: rolls.by,
      stay: (at) => {
        pointAt(at)
        drag(true)
      },
      drag: (at) => {
        // Where it stayed, and not where it is by now.
        if (!isDragging) button(true, 1)
        isDragging = true
        pointAt(at)
      },
      leave: () => {
        if (isDragging) button(false, 1)
        isDragging = false
        drag(false)
      },
      // All of it is seen, and there is nowhere to move it: as on a trackpad they scroll what is there.
      pan: (x, y) => (seesAll() ? rolls.by(-x, -y) : look(x, y, 1, { x: 0, y: 0 })),
      look,
      swipe: onTrackpad.swipe,
    })
    /** Those that are on the picture and point at it. */
    const pointing = new Set<number>()
    /** Fingers on the buttons of the trackpad, which hold them while another one moves, or they do. */
    const onButtons = new Map<number, { zone: HTMLElement; which: number; x: number; y: number; moves: boolean }>()
    const leaveButton = (id: number) => {
      const held = onButtons.get(id)
      if (!held) return false
      onButtons.delete(id)
      delete held.zone.dataset.held
      button(false, held.which)
      if (held.which === 1) drag(false)
      return true
    }
    /** All that points at the trackpad is a finger. */
    const isFinger = (e: PointerEvent) => e.pointerType === "touch" || e.currentTarget === pad
    const surfaces = pad ? [el, pad] : [el]
    const ends = fingerEnds(surfaces, (id, cancelled) => {
      if (leaveButton(id)) return
      if (pointing.delete(id)) onPicture.up(id, cancelled)
      else fingers.up(id, cancelled)
      rolls.leave()
    })
    /** Of the mouse. When several were down, the end is told of the last one only. */
    let clicked: number | undefined
    /** It was pressed below the menu bar. */
    let isFromBelow = false
    /** Where it was last. */
    let mouseAt: Place | undefined
    const followMouse = (e: PointerEvent) => {
      const now = { x: e.clientX, y: e.clientY }
      if (!mouseAt) mouse(true)
      // A press is for what was seen there.
      else if (e.type === "pointermove") push(mouseAt, now)
      mouseAt = now
      follow(e, true)
    }
    const down = (e: PointerEvent) => {
      if (!(e.currentTarget instanceof HTMLElement) || !(e.target instanceof Element)) return
      e.currentTarget.setPointerCapture(e.pointerId)
      if (isFinger(e)) {
        ends.down(e)
        mouseAt = undefined
        mouse(false)
        rolls.stop()
        turns.stop()
        movedAt = e.timeStamp
        const zone = e.target.closest<HTMLElement>("[data-button]")
        if (zone) {
          const which = Number(zone.dataset.button)
          onButtons.set(e.pointerId, { zone, which, x: e.clientX, y: e.clientY, moves: false })
          zone.dataset.held = ""
          button(true, which)
          if (which === 1) drag(true)
          return
        }
        if (points && e.currentTarget === el) {
          pointing.add(e.pointerId)
          return onPicture.down(e.pointerId, { x: e.clientX, y: e.clientY })
        }
        if (e.isPrimary)
          touched = e.currentTarget === el && pad?.checkVisibility() ? { x: e.clientX, y: e.clientY } : undefined
        return fingers.down(e.pointerId, { x: e.clientX, y: e.clientY })
      }
      turns.stop()
      // The field keeps the focus.
      e.preventDefault()
      // A pen comes without a keyboard, and iOS would bring up its own.
      if (e.pointerType !== "pen" || !isIos(navigator) || hasMouse()) field.current?.focus({ preventScroll: true })
      followMouse(e)
      // The computer knows no others, such as the one that goes back.
      clicked = pressed[e.button]
      isFromBelow = at.current.y > BELOW_TOP
      if (clicked === undefined) return
      tellModifiers(e)
      button(true, clicked)
    }
    const move = (e: PointerEvent) => {
      movesAt = e.timeStamp
      const held = onButtons.get(e.pointerId)
      if (held) {
        const [x, y] = [e.clientX - held.x, e.clientY - held.y]
        if (!held.moves && Math.hypot(x, y) < STILL_PX) return
        Object.assign(held, { x: e.clientX, y: e.clientY, moves: true })
        return onTrackpad.move(x, y)
      }
      if (isFinger(e))
        return (pointing.has(e.pointerId) ? onPicture : fingers).move(e.pointerId, { x: e.clientX, y: e.clientY })
      // They are held here now, and there the button is up already.
      if (isHolding()) {
        stopPull()
        return void (clicked = undefined)
      }
      const { clientX, clientY } = e
      const moves = () => {
        follow({ clientX, clientY }, true)
        tell({ type: "move", at: at.current })
      }
      followMouse(e)
      if (clicked === 1 && !isIn(e)) outside(e, at.current)
      moves()
      pull(e, moves)
    }
    const up = (e: PointerEvent) => {
      if (isFinger(e)) return
      if (isHolding()) return void (clicked = undefined)
      follow(e, true)
      if (clicked === undefined) return
      button(false, clicked)
      clicked = undefined
    }
    // On an iPad, where the picture can be made larger. Elsewhere it is for the computer.
    const zooms = matchMedia("(pointer: coarse)").matches
    const turns = glideAlone((x, y) => scroll(x, y, slideOf(system)))
    settle.current = () => {
      rolls.stop()
      turns.stop()
    }
    let turn = { zooms: false, at: -Infinity }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      if (pinch(e)) return
      if (zooms) {
        // Safari on an iPad says nothing of a pinch on its trackpad, so there it is Control, as on a Mac. A computer that
        // zooms with Ctrl itself has it from ⌘.
        const isPinch = e.ctrlKey && !modifiers.hasControl()
        const isOther = e.timeStamp - turn.at > TURN_MS
        turn = { zooms: isOther ? isPinch || modifiers.hasControl() : turn.zooms, at: e.timeStamp }
        if (turn.zooms) {
          turns.stop()
          return look(0, 0, Math.exp(-e.deltaY / (isPinch ? PINCH_PX : TURN_PX)), { x: e.clientX, y: e.clientY })
        }
      }
      // The picture may have moved under a mouse that rests, or a finger was somewhere else since.
      follow(e, true)
      tellModifiers(e)
      if (zooms && e.deltaMode === 0 && !isWheel(e)) return turns.by(e.deltaX, e.deltaY)
      turns.stop()
      const { x, y } = notchesOf(e, system)
      scroll(x, y, 1)
    }
    const menu = (e: Event) => e.preventDefault()
    const stay = () => stopPull()
    for (const surface of surfaces) {
      surface.addEventListener("pointerdown", down)
      surface.addEventListener("pointermove", move)
      surface.addEventListener("pointerup", up)
      surface.addEventListener("pointercancel", up)
      surface.addEventListener("contextmenu", menu)
      // After a finger's tap: it would take the focus from the field, and with it the keys.
      surface.addEventListener("mousedown", menu)
    }
    el.addEventListener("wheel", wheel, { passive: false })
    el.addEventListener("pointerleave", stay)
    return () => {
      settle.current?.()
      settle.current = undefined
      fingers.end()
      onPicture.end()
      for (const id of [...onButtons.keys()]) leaveButton(id)
      ends.end()
      for (const surface of surfaces) {
        surface.removeEventListener("pointerdown", down)
        surface.removeEventListener("pointermove", move)
        surface.removeEventListener("pointerup", up)
        surface.removeEventListener("pointercancel", up)
        surface.removeEventListener("contextmenu", menu)
        surface.removeEventListener("mousedown", menu)
      }
      el.removeEventListener("wheel", wheel)
      el.removeEventListener("pointerleave", stay)
    }
  }, [active, points, holdDrags, system, canvas, size, pad, field])

  useEffect(() => {
    const el = field.current
    if (!el) return
    if (!active) {
      // The connection may be gone for a moment, and the person types on.
      const typed = () => lost.pause()
      el.addEventListener("keydown", typed)
      return () => el.removeEventListener("keydown", typed)
    }
    /**
     * Whether the word of an input method is for the computer. To look for it is no rest, however long it takes. One that
     * was begun while nobody listened is not.
     */
    let isWordHeard = false
    /** What it is so far, and how much of that the computer was told of before its end. */
    let [word, told] = ["", ""]
    const untold = (text: string) => (text.startsWith(told) ? text.slice(told.length) : text)
    const composes = () => {
      isWordHeard &&= counts()
      if (!isWordHeard) lost.pause()
    }
    /** The keys that paste were pressed, and the browser has not said yet what. */
    let pasting: { codes: string[]; timer: ReturnType<typeof setTimeout> } | undefined
    const pasted = (text: string, other = "") => {
      if (!pasting) return
      clearTimeout(pasting.timer)
      void tellPaste(text, other, pasting.codes)
      pasting = undefined
    }
    const begun = () => {
      word = told = ""
      isWordHeard = true
      composes()
    }
    const key = (e: KeyboardEvent) => {
      const down = e.type === "keydown"
      const known = KEYS[thereNow(e.code)]
      // The keys of an input method make a word, which comes when it is done.
      if (e.isComposing || e.keyCode === 229) {
        if (!down && modifiers.change(e.code, false, false)) tell({ type: "key", down, key: known! })
        return e.isComposing ? composes() : void counts()
      }
      // The one that stays here: with the keyboard alone there is no other way out.
      if (down && e.key === "Escape" && e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault()
        e.stopPropagation()
        return leave()
      }
      // A Mac says "down" when Caps Lock goes on and "up" when it goes off, so what counts is the state.
      const locked = e.getModifierState("CapsLock")
      const goesWithOthers = isModifier(e.code)
      const isHeard = goesWithOthers ? hears() : counts()
      // Windows says AltGr as Ctrl and Alt. As ⌘ the first would make a shortcut of what is only a letter.
      if (down && e.key === "AltGraph" && thereNow("ControlLeft") === "MetaLeft" && modifiers.has("ControlLeft"))
        if (modifiers.change("ControlLeft", false, false)) tell({ type: "key", down: false, key: KEYS.MetaLeft! })
      if (isHeard) {
        if (locked !== capsLock.current) tellKeys(["CapsLock"])
        capsLock.current = locked
      }
      if (known === undefined) return
      e.stopPropagation()
      // Only then the browser says what is pasted.
      if (!(down && !e.repeat && isHeard && pastes() && letter(e) === "v")) e.preventDefault()
      if (e.code === "CapsLock") return
      if (goesWithOthers ? !modifiers.change(e.code, down, isHeard) : !isHeard) return
      // What is typed after a paste comes after it.
      if (down && !goesWithOthers && !e.repeat) pasted("")
      const shortcut = down && !goesWithOthers && pastes() ? letter(e) : undefined
      if (shortcut === "c" || shortcut === "x") copies()
      if (shortcut === "v" && !e.repeat) {
        const main = system === "mac" ? "MetaLeft" : "ControlLeft"
        pasting = {
          codes: [...(e.shiftKey ? ["ShiftLeft"] : []), main, e.code],
          timer: setTimeout(() => pasted(""), PASTE_MS),
        }
        return
      }
      if (down && !goesWithOthers) tellModifiers(e)
      const tells = down && !goesWithOthers ? tellsOf(e, isMac(), system) : [down]
      for (const down of tells) tell({ type: "key", down, key: known })
      // Nor does a Mac say it of a key that was down before Command.
      if (!down && e.key === "Meta") releaseAll()
      else if (!down) used()
    }
    const paste = (e: ClipboardEvent) => {
      if (!pasting) return
      e.preventDefault()
      e.stopPropagation()
      const data = e.clipboardData
      const text = data?.getData("text/plain") ?? ""
      // Its kinds and sizes tell one picture from the next.
      const files = Array.from(data?.files ?? [], (file) => `${file.type}:${file.size}`)
      pasted(text, text ? "" : [...(data?.types ?? []), ...files].join(" "))
    }
    const input = (e: InputEvent) => {
      if (e.isComposing) return
      e.preventDefault()
      const softKey = softKeyOf(e.inputType)
      if (softKey) tellKeys([softKey])
      else tellText(e.data ?? e.dataTransfer?.getData("text/plain") ?? "")
    }
    const composing = (e: CompositionEvent) => void (word = e.data)
    const composed = (e: CompositionEvent) => {
      const text = untold(e.data)
      word = told = ""
      composes()
      if (isWordHeard && text) tellText(text)
      isWordHeard = true
      fillField(el)
    }
    finishWord.current = () => {
      const text = untold(word)
      if (!isWordHeard || !text) return
      told = word
      tellText(text)
      // Its end may be told of nevertheless, and with more.
      fillField(el)
    }
    const keyboard = keepsKeyboardAway(el)
    const blur = () => {
      if (pasting) clearTimeout(pasting.timer)
      pasting = undefined
      releaseAll()
      modifiers.forget()
    }
    fillField(el)
    el.addEventListener("keydown", key)
    el.addEventListener("keyup", key)
    el.addEventListener("paste", paste)
    el.addEventListener("beforeinput", input)
    el.addEventListener("compositionstart", begun)
    el.addEventListener("compositionupdate", composing)
    el.addEventListener("compositionend", composed)
    el.addEventListener("blur", blur)
    return () => {
      el.removeEventListener("keydown", key)
      el.removeEventListener("keyup", key)
      el.removeEventListener("paste", paste)
      el.removeEventListener("beforeinput", input)
      el.removeEventListener("compositionstart", begun)
      el.removeEventListener("compositionupdate", composing)
      el.removeEventListener("compositionend", composed)
      finishWord.current = undefined
      keyboard()
      el.removeEventListener("blur", blur)
      blur()
    }
  }, [active, system, field, lost, modifiers])
  return { held: [...held, ...under.flat()], hold, press, keepDown, roll }
}
