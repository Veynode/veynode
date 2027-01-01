import { MODIFIERS } from "@veynode/protocol/keys"
import { type RefObject, useEffect, useEffectEvent, useRef, useState } from "react"

import { fingerEnds } from "../../../shell/finger-ends"
import { isMac } from "../../../shell/shortcuts"
import { glideAlone } from "../../../shell/pad/glide"
import { fillField, hideKeyboard } from "../../../shell/soft-keyboard"
import { pasteInto } from "./clipboard"
import { fingersOn, type Point } from "./fingers"
import type { Keys } from "./in-page"
import { modifiersOf, type Press, pressOf, softPressOf } from "./keys"
import type { LivePage } from "./page"
import { keyOf } from "./page-keys"
import { usePageView } from "./use-page"

const BUTTONS = ["left", "middle", "right", "back", "forward"]
const CLICKS_MS = 400
const CLICKS_PX = 4
const LINE_PX = 40
/** After this a finger that rests has asked for a menu, as on a phone. */
const HOLD_MS = 500
/** How long a field goes without a keyboard before one is offered. */
const OFFER_MS = 500
/** How long another field has the keyboard, so that an input method is done with a word. */
const RENEW_MS = 50
const HOLD_PX = 10
/** A finger is told of so often at least, if this device says so. */
const STEP_MS = 14

/** The phone is to show the keyboard that the field of the page wants. */
function keysFor(field: HTMLTextAreaElement | null, { mode, enter }: Keys) {
  if (!field) return
  if (field.inputMode !== mode) field.inputMode = mode
  if (field.enterKeyHint !== enter) field.enterKeyHint = enter
}

/**
 * The person's pointer, fingers and keys on the picture of a page. `offersKeys`: they pressed a field with a finger, and
 * the browser shows its keyboard only when they press once more: `writes` is for that button, and for one that is always
 * there. What is written in may be no field that the page knows of, such as a drawing of one.
 */
export function useRemoteInput({
  page,
  canvas,
  field,
  scale,
  active,
  pads,
  onWriting,
}: {
  page: LivePage
  canvas: RefObject<HTMLCanvasElement | null>
  field: RefObject<HTMLTextAreaElement | null>
  scale: number
  active: boolean
  /** Fingers use a trackpad, which `use-page-pad.ts` hears. */
  pads: boolean
  onWriting: (writes: boolean) => void
}) {
  const { inField, keys } = usePageView(page)
  const [isWriting, setWriting] = useState(false)
  const [wasTouched, setTouched] = useState(false)
  const touched = pads || wasTouched
  /** They asked for the keyboard where the page has no field, and have not put it away. */
  const isAsked = useRef(false)
  const scaleNow = useEffectEvent(() => scale)
  const tellWriting = useEffectEvent((writes: boolean) => {
    setWriting(writes)
    onWriting(writes)
  })

  useEffect(() => {
    const el = canvas.current
    if (!el || !active) return
    const mac = isMac()
    const at = (e: MouseEvent): Point => {
      const box = el.getBoundingClientRect()
      // The picture may be drawn larger than it is laid out.
      const by = scaleNow() * page.zoom * (box.width / el.offsetWidth)
      return { x: (e.clientX - box.left) / by, y: (e.clientY - box.top) / by }
    }
    const held = (e: MouseEvent) => modifiersOf(e, mac, page.isMac)
    const mouse = (type: string, e: PointerEvent, more: object) =>
      page.tell("Input.dispatchMouseEvent", { type, ...at(e), modifiers: held(e), buttons: e.buttons, ...more })

    /** What moves goes once for each picture: what came before it would not be seen. */
    let moving = 0
    let moved: (() => void) | undefined
    let rolled: (() => void) | undefined
    const settle = () => {
      cancelAnimationFrame(moving)
      moving = 0
      const [move, roll] = [moved, rolled]
      moved = rolled = undefined
      move?.()
      roll?.()
    }
    const soon = () => void (moving ||= requestAnimationFrame(settle))
    const later = (move: () => void) => {
      moved = move
      soon()
    }

    let last = { x: 0, y: 0, at: 0, times: 0 }
    const fingers = fingersOn()
    /** When the last thing was that the page was told of a finger. */
    let steppedAt = 0
    /** `at`: when that was, as an event has it. */
    const touch = (type: string, at: number) => {
      steppedAt = at
      page.tell("Input.dispatchTouchEvent", {
        ...{ type, ...page.timeOf(at), modifiers: page.pressed.bits() },
        touchPoints: type === "touchEnd" || type === "touchCancel" ? [] : fingers.points(),
      })
    }
    /** The browser of the page sees no long press in what it is sent, but knows a right click. */
    let holding: { timer: ReturnType<typeof setTimeout>; x: number; y: number } | undefined
    /** It has asked for it, and is still down. */
    let isHeld = false
    /** Where a finger that has selected a word is taken along the text. */
    let selects = false
    const letGo = () => {
      clearTimeout(holding?.timer)
      holding = undefined
    }
    const hold = (e: PointerEvent) => {
      const timer = setTimeout(() => {
        holding = undefined
        isHeld = true
        for (const type of ["mousePressed", "mouseReleased"]) mouse(type, e, { button: "right", clickCount: 1 })
      }, HOLD_MS)
      holding = { timer, x: e.clientX, y: e.clientY }
    }
    const ends = fingerEnds([el], (id, cancelled, e) => {
      letGo()
      settle()
      isHeld = false
      if (selects) {
        selects = false
        fingers.lift(id)
        return void page.selectedAll()
      }
      // A fast one may come to its last place only as it is lifted.
      const last = !cancelled && e.type === "pointerup" ? at(e as PointerEvent) : undefined
      const before = fingers.points().length === 1 ? fingers.points()[0] : undefined
      if (last && before && Math.hypot(last.x - before.x, last.y - before.y) >= 1) {
        fingers.put(id, last)
        touch("touchMove", e.timeStamp)
      }
      fingers.lift(id)
      const isOver = fingers.points().length === 0
      // What the menu is about is not pressed as well.
      touch(cancelled || page.view().menu ? "touchCancel" : isOver ? "touchEnd" : "touchMove", e.timeStamp)
    })
    /** Whether the finger is on something to write in, as soon as the page has said so. */
    let willWrite = false
    /** It was given the keyboard before the page had said that itself. */
    let isGuess = false
    let byFinger = false
    const isFinger = (e: PointerEvent) => e.pointerType === "touch" || page.isTouched

    const isCoarse = matchMedia("(pointer: coarse)").matches
    /**
     * A mouse or a pen: what is typed goes to the page. On a tablet it may have no keyboard, and the one on the screen
     * is only for a field.
     */
    const takeKeys = (e: PointerEvent) => {
      const el = field.current
      if (!el) return
      const known = isCoarse ? page.fieldIn(at(e)) : undefined
      if (known) keysFor(el, known.keys)
      else if (isCoarse) hideKeyboard(el)
      el.focus({ preventScroll: true })
      if (!isCoarse || known) return
      page.isFieldAt(at(e)).then(
        (is) => {
          if (!is || document.activeElement !== el) return
          keysFor(el, page.view().keys)
          el.focus({ preventScroll: true })
        },
        () => {},
      )
    }

    const down = (e: PointerEvent) => {
      glides.stop()
      if (pads && e.pointerType === "touch") return
      el.setPointerCapture(e.pointerId)
      settle()
      byFinger = e.pointerType === "touch"
      if (isFinger(e) && e.pointerType !== "touch" && e.button !== 0) {
        // As a finger it would press what it is on.
        e.preventDefault()
        if (e.button !== 2) return
        // Its menu comes there.
        page.clickedAt = { x: e.clientX, y: e.clientY }
        for (const type of ["mousePressed", "mouseReleased"]) mouse(type, e, { button: "right", clickCount: 1 })
        return takeKeys(e)
      }
      if (isFinger(e)) {
        page.clickedAt = undefined
        setTouched(e.pointerType === "touch")
        ends.down(e)
        fingers.put(e.pointerId, at(e))
        const known = e.pointerType === "touch" ? page.fieldIn(at(e)) : undefined
        willWrite = known !== undefined
        isGuess = false
        page.touched()
        if (known) keysFor(field.current, known.keys)
        if (e.pointerType === "touch")
          void page.isFieldAt(at(e)).then(
            (is) => {
              willWrite = is
              // It was one a moment ago.
              if (!is && isGuess) field.current?.blur()
              isGuess = false
            },
            () => {},
          )
        else e.preventDefault()
        touch("touchStart", e.timeStamp)
        letGo()
        if (e.pointerType === "touch" && fingers.points().length === 1) hold(e)
        if (e.pointerType !== "touch") takeKeys(e)
        return
      }
      e.preventDefault()
      page.clickedAt = { x: e.clientX, y: e.clientY }
      setTouched(false)
      takeKeys(e)
      const isNear = Math.hypot(e.clientX - last.x, e.clientY - last.y) < CLICKS_PX && e.timeStamp - last.at < CLICKS_MS
      last = { x: e.clientX, y: e.clientY, at: e.timeStamp, times: isNear ? last.times + 1 : 1 }
      mouse("mousePressed", e, { button: BUTTONS[e.button] ?? "left", clickCount: last.times })
    }
    const move = (e: PointerEvent) => {
      if (pads && e.pointerType === "touch") return
      if (isFinger(e)) {
        if (!fingers.has(e.pointerId)) return
        // While this page is busy, steps of a swipe come as one: without those in between it would count as standing still.
        const missed = fingers.points().length === 1 && !isHeld ? (e.getCoalescedEvents?.() ?? []) : []
        for (const one of missed) {
          if (one.timeStamp - steppedAt < STEP_MS || e.timeStamp - one.timeStamp < STEP_MS) continue
          settle()
          fingers.put(e.pointerId, at(one))
          touch("touchMove", one.timeStamp)
        }
        fingers.put(e.pointerId, at(e))
        const { menu } = page.view()
        if (isHeld && !selects && menu?.text && !menu.field && !menu.link) {
          selects = true
          page.tell("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] })
        }
        if (selects) return later(() => page.selectTo(at(e)))
        if (holding && Math.hypot(e.clientX - holding.x, e.clientY - holding.y) > HOLD_PX) letGo()
        return later(() => touch("touchMove", e.timeStamp))
      }
      later(() => mouse("mouseMoved", e, { button: e.buttons & 1 ? "left" : e.buttons & 2 ? "right" : "none" }))
    }
    const up = (e: PointerEvent) => {
      if (isFinger(e)) return
      settle()
      mouse("mouseReleased", e, { button: BUTTONS[e.button] ?? "left", clickCount: last.times })
    }
    // In the tap itself, or iOS shows no keyboard. Once it is there, the fields for a sign-in can take it over.
    const click = () => {
      if (willWrite) {
        isGuess = true
        // A mouse may have been there before.
        if (field.current?.inputMode === "none") keysFor(field.current, page.view().keys)
        field.current?.focus({ preventScroll: true })
      }
      if (byFinger) page.tapped()
      page.pressed.used()
    }
    let [rollX, rollY] = [0, 0]
    let wheeled: WheelEvent | undefined
    const roll = (x: number, y: number) => {
      const e = wheeled!
      rollX += x
      rollY += y
      rolled = () => {
        const roll = { type: "mouseWheel", ...at(e), modifiers: held(e), deltaX: rollX, deltaY: rollY }
        page.tell("Input.dispatchMouseEvent", roll)
        ;[rollX, rollY] = [0, 0]
      }
      soon()
    }
    // The trackpad of a tablet says nothing more once the fingers have left it.
    const glides = glideAlone(roll)
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      wheeled = e
      const inPixels = e.deltaMode === WheelEvent.DOM_DELTA_PIXEL
      // With Control it may zoom, and that is not to go on.
      if (isCoarse && inPixels && !e.ctrlKey && !e.metaKey) return glides.by(e.deltaX, e.deltaY)
      glides.stop()
      const unit = inPixels ? 1 : LINE_PX
      roll(e.deltaX * unit, e.deltaY * unit)
    }
    const menu = (e: Event) => e.preventDefault()
    el.addEventListener("pointerdown", down)
    el.addEventListener("pointermove", move)
    el.addEventListener("pointerup", up)
    el.addEventListener("pointercancel", up)
    el.addEventListener("click", click)
    el.addEventListener("wheel", wheel, { passive: false })
    el.addEventListener("contextmenu", menu)
    return () => {
      glides.stop()
      cancelAnimationFrame(moving)
      letGo()
      ends.end()
      if (fingers.points().length > 0) page.tell("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] })
      el.removeEventListener("pointerdown", down)
      el.removeEventListener("pointermove", move)
      el.removeEventListener("pointerup", up)
      el.removeEventListener("pointercancel", up)
      el.removeEventListener("click", click)
      el.removeEventListener("wheel", wheel)
      el.removeEventListener("contextmenu", menu)
    }
  }, [page, canvas, field, active, pads])

  useEffect(() => {
    const el = field.current
    if (!el || !active) return
    const mac = isMac()
    const write = (text: string) => void (text && page.tell("Input.insertText", { text }))
    const press = (down: boolean, e: Parameters<typeof pressOf>[1], held?: number) =>
      page.tell("Input.dispatchKeyEvent", pressOf(down, e, held ?? modifiersOf(e, mac, page.isMac), page.isMac))
    const copy = async (cuts: boolean) => {
      // With nothing to copy, what is on the clipboard stays there.
      const text = page.selected().then((said) => said || Promise.reject(new Error("Nothing is selected")))
      // At once, with what is not there yet: a browser lets a page copy only in the press itself.
      await navigator.clipboard.write([
        new ClipboardItem({ "text/plain": text.then((said) => new Blob([said], { type: "text/plain" })) }),
      ])
      if (cuts) press(true, softPressOf("deleteContentBackward")!)
    }
    /** A shortcut that is for this app, or for the clipboard of this device. Whether it was one. `otherwise`: as a key. */
    const shortcut = (letter: string, otherwise: () => void): boolean => {
      const step = ({ "=": 1, "+": 1, "-": -1, "0": 0 } as const)[letter]
      if (letter === "r") page.reload()
      else if (letter === "f" && page.onFind) page.onFind()
      else if (step !== undefined && page.onZoom) page.onZoom(step)
      // With nothing selected it may be meant for a program, such as one in a terminal.
      else if (letter === "c" || letter === "x") void copy(letter === "x").catch(otherwise)
      else return false
      return true
    }
    /** A character for the modifiers of the row, which are for a key. Whether there were any. */
    const pressHeld = (character: string, e?: KeyboardEvent): boolean => {
      const held = page.pressed.bits()
      if (held === 0 || [...character].length !== 1) return false
      const isUpper = (held & MODIFIERS.Shift) !== 0
      const key = isUpper ? character.toUpperCase() : character
      const { code, keyCode } = e?.code ? e : keyOf(character)
      const none = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false }
      const one: Press = { key, code, keyCode, repeat: false, location: 0, ...none }
      const strike = () => {
        press(true, one, held)
        press(false, one, held)
      }
      const letter = character.toLowerCase()
      if (held !== (page.isMac ? MODIFIERS.Meta : MODIFIERS.Control)) strike()
      else if (letter === "v") pasteInto(page)
      else if (!shortcut(letter, strike)) strike()
      page.pressed.used()
      return true
    }
    /** The letter that an input method was just given was for a modifier of the row. */
    let isSpent = false
    const key = (e: KeyboardEvent) => {
      const down = e.type === "keydown"
      // The keys of an input method make a word, which comes when it is done. With a modifier of the row it is a key, and
      // is pressed here where its name is told: only in this event does iOS let the clipboard be read and written.
      if (e.isComposing || e.keyCode === 229) {
        if (down) isSpent = pressHeld(e.key)
        return
      }
      const main = mac ? e.metaKey : e.ctrlKey
      const letter = e.key.toLowerCase()
      if (down && pressHeld(e.key, e)) {
        e.preventDefault()
        return e.stopPropagation()
      }
      // What is on the clipboard of this device comes as the browser's own event.
      if (main && letter === "v") return
      e.preventDefault()
      e.stopPropagation()
      if (main && down && !e.shiftKey && !e.altKey) {
        if (shortcut(letter, () => {})) return
      }
      // Windows has the key for the third sign on a key as Control and Alt together.
      const held = e.getModifierState("AltGraph") ? 0 : modifiersOf(e, mac, page.isMac)
      press(down, e, held | page.pressed.bits())
      // Return, or an arrow: what the row held was for it.
      if (!down && !["Alt", "Control", "Meta", "Shift"].includes(e.key)) page.pressed.used()
    }
    const input = (e: InputEvent) => {
      if (e.isComposing) return
      e.preventDefault()
      const soft = softPressOf(e.inputType)
      if (soft) {
        press(true, soft, page.pressed.bits())
        press(false, soft, page.pressed.bits())
        return page.pressed.used()
      }
      const text = e.data ?? ""
      if (!pressHeld(text)) write(text)
    }
    const paste = (e: ClipboardEvent) => {
      e.preventDefault()
      write(e.clipboardData?.getData("text/plain") ?? "")
    }
    /** What an input method makes so far, and how much of that the page was told of before its end. */
    let [word, told] = ["", ""]
    const untold = (text: string) => (text.startsWith(told) ? text.slice(told.length) : text)
    const begun = () => void (word = told = "")
    /** It has lost the focus and will have it again at once. */
    let isRenewing = false
    /**
     * Ends what the input method makes. The one of iOS is only done with it in another field: a new value under its
     * hands confuses it for good, and the same field again at once is no other. The keyboard stays meanwhile.
     */
    const renew = () => {
      told = word
      if (isRenewing) return
      isRenewing = true
      const other = el.cloneNode() as HTMLTextAreaElement
      el.after(other)
      other.focus({ preventScroll: true })
      setTimeout(() => {
        if (document.activeElement === other) el.focus({ preventScroll: true })
        other.remove()
        isRenewing = false
        if (document.activeElement !== el) blur()
      }, RENEW_MS)
    }
    const composing = (e: CompositionEvent) => {
      word = e.data
      const text = untold(word)
      if (isSpent || pressHeld(text)) {
        isSpent = false
        return renew()
      }
      page.tell("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length })
    }
    const composed = (e: CompositionEvent) => {
      write(untold(e.data))
      word = told = ""
      fillField(el)
    }
    const finish = () => {
      const text = untold(word)
      if (!text) return
      write(text)
      renew()
    }
    page.pressed.finishWord = finish
    const focus = () => tellWriting(true)
    const blur = () => {
      if (isRenewing) return
      isAsked.current = false
      tellWriting(false)
      page.pressed.release()
    }
    fillField(el)
    el.addEventListener("keydown", key)
    el.addEventListener("keyup", key)
    el.addEventListener("beforeinput", input)
    el.addEventListener("paste", paste)
    el.addEventListener("compositionstart", begun)
    el.addEventListener("compositionupdate", composing)
    el.addEventListener("compositionend", composed)
    el.addEventListener("focus", focus)
    el.addEventListener("blur", blur)
    return () => {
      el.removeEventListener("keydown", key)
      el.removeEventListener("keyup", key)
      el.removeEventListener("beforeinput", input)
      el.removeEventListener("paste", paste)
      el.removeEventListener("compositionstart", begun)
      el.removeEventListener("compositionupdate", composing)
      el.removeEventListener("compositionend", composed)
      el.removeEventListener("focus", focus)
      el.removeEventListener("blur", blur)
      page.pressed.finishWord = undefined
      page.pressed.release()
    }
  }, [page, field, active])

  // Also when the focus goes on to another field while the keyboard is there.
  useEffect(() => keysFor(field.current, keys), [field, keys])

  // A keyboard on the screen goes when there is nothing to write in any more.
  useEffect(() => {
    if (touched && !inField && !isAsked.current) field.current?.blur()
  }, [field, touched, inField])

  // Not in the tap itself: in iOS, what that brings onto the screen takes the click from it, and with it the keyboard.
  const lacksKeys = active && touched && inField !== false && !isWriting
  const [offersKeys, setOffersKeys] = useState(false)
  useEffect(() => {
    if (!lacksKeys) return
    const timer = setTimeout(() => setOffersKeys(true), OFFER_MS)
    return () => {
      clearTimeout(timer)
      setOffersKeys(false)
    }
  }, [lacksKeys])

  return {
    offersKeys: lacksKeys && offersKeys,
    writes: () => {
      isAsked.current = !inField
      keysFor(field.current, keys)
      field.current?.focus({ preventScroll: true })
    },
  }
}
