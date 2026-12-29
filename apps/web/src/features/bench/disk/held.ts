import { atom, getDefaultStore } from "jotai"
import type { PointerEvent as Press } from "react"

import { isMac } from "../../../shell/shortcuts"
import { type Box, type Point } from "../carry"
import { saysOf, saysOfChat, saysOfStrip } from "./transfer"
import type { Held, Spot } from "./where"

export type Target = { spot: Spot } | { chat: string }
/** What is held. `folders`: those of its paths that are one. */
export type Files = { held: Held; folders: string[] }
/** What is under the files that are held. `can`: false says only why not. */
type Over = {
  key: string
  box: Box
  look: "row" | "room" | "screen"
  says: string
  can: boolean
  isDrawn?: boolean | undefined
}
type Now = Files & { over: Over | undefined }

/** The files that the person holds. `HeldFiles` draws them. */
export const heldAtom = atom<Now | undefined>(undefined)
const store = getDefaultStore()

/** So far a mouse goes until it drags, and a finger may tremble. */
export const SLOP = 5
/** So long a finger rests on them to lift them; before that it scrolls the list. */
const LIFT_MS = 250
/** What is held over a folder, a computer or a tab for so long opens it. */
const OPENS_MS = 750
/** So near the edge of a list it scrolls, and at the most so many px with each frame. */
const EDGE = 36
const FASTEST = 14

const at: Point = { x: 0, y: 0 }
let layer: HTMLElement | null = null
let ghost: HTMLElement | null = null
/** The layer is over everything, or an App would take the pointer. What it follows with is drawn without React. */
export function setLayer(element: HTMLElement | null): void {
  layer = element
  ghost = element?.querySelector<HTMLElement>("[data-ghost]") ?? null
  follow()
}
const follow = () => {
  if (ghost) ghost.style.transform = `translate(${at.x + 10}px, ${at.y + 8}px)`
}

/** For an element that takes files. `opens`: what is held over it for a while presses it, once or twice. */
export const dropsAt = ({ on, path }: Spot, look: "row" | "room", opens?: "click" | "dblclick") => ({
  "data-drop": `${on}\n${path}`,
  "data-drop-look": look,
  "data-drop-opens": opens,
})

const strips = new WeakMap<HTMLElement, (files: Files) => void>()
/** For a strip of tabs, which has `data-strip` with its chat: what is let go beside its tabs is opened there. */
export function opensAt(strip: HTMLElement | null, open: (files: Files) => void): void {
  if (strip) strips.set(strip, open)
}

/**
 * What else takes files, wherever on it they are let go. `says`: what would become of them, and undefined is nothing;
 * `isDrawn`: it draws them itself. `over` is called with each frame while they are held there, and then `leave` or `land`.
 */
export type Taker = {
  says: (files: Files) => { says: string; can: boolean; isDrawn?: boolean } | undefined
  over: (files: Files, at: Point) => void
  leave: () => void
  land: (files: Files, at: Point) => void
}
const takers = new WeakMap<HTMLElement, Taker>()
/** For an element that has `data-takes`. */
export function takesAt(element: HTMLElement | null, taker: Taker): void {
  if (element) takers.set(element, taker)
}

const TAKES = "[data-drop], [data-tab], [data-strip], [data-chat], [data-session], [data-takes]"
/** Whether files that are held there are over something that may take them. */
export const isOverTaker = (x: number, y: number): boolean => document.elementFromPoint(x, y)?.closest(TAKES) != null

type Found = { element: HTMLElement; target?: Target | "strip" | Taker; over?: Over }
function find(files: Files): Found | undefined {
  const { held, folders } = files
  const under = document.elementsFromPoint(at.x, at.y).find((one) => !layer?.contains(one))
  const element = under?.closest<HTMLElement>(TAKES)
  if (!element) return undefined
  const { drop, session, strip, dropLook, takes } = element.dataset
  const taker = takes === undefined ? undefined : takers.get(element)
  // Of the row of a chat in the sidebar, or of the chat itself.
  const chat = session ?? element.dataset.chat
  const isStrip = drop === undefined && strip !== undefined
  if (drop === undefined && chat === undefined && !isStrip && !taker) return { element }
  const [on = "", path = ""] = (drop ?? "").split("\n")
  const target = taker ?? (isStrip ? "strip" : drop === undefined ? { chat: chat! } : { spot: { on, path } })
  const says =
    target === "strip"
      ? saysOfStrip(held, folders, strip || undefined)
      : "land" in target
        ? target.says(files)
        : "chat" in target
          ? saysOfChat(held, target.chat)
          : saysOf(held, target.spot)
  if (!says) return { element }
  const { left, top, width, height } = element.getBoundingClientRect()
  const over: Over = {
    ...says,
    key: drop ?? chat ?? (taker ? `takes ${takes}` : `strip ${strip}`),
    box: { left, top, width, height },
    look: taker ? "screen" : dropLook === "row" || session !== undefined || isStrip ? "row" : "room",
  }
  return { element, target, over }
}

/** The list under it goes on where it is held near an edge. */
export function scrollNear(list: HTMLElement | null | undefined, y: number): void {
  if (!list) return
  const { top, bottom } = list.getBoundingClientRect()
  const [up, down] = [top + EDGE - y, y - (bottom - EDGE)]
  const by = up > 0 ? -up : down > 0 ? down : 0
  if (by !== 0) list.scrollTop += Math.max(-1, Math.min(1, by / EDGE)) * FASTEST
}

const same = (a: Over | undefined, b: Over | undefined) => JSON.stringify(a) === JSON.stringify(b)

/** The click that follows a drag is none. */
export function hushClick(): void {
  const hush = (click: Event) => {
    click.stopPropagation()
    click.preventDefault()
  }
  window.addEventListener("click", hush, { capture: true })
  setTimeout(() => window.removeEventListener("click", hush, { capture: true }), 50)
}

/** Given up while the button is still down: what comes of letting it go is no click either. */
export const hushRelease = () => window.addEventListener("pointerup", hushClick, { once: true })

/** Files are held, wherever they go: the row they were taken from may be gone by then. */
export const isHolding = (): boolean => store.get(heldAtom) !== undefined

/**
 * A press on a file: with a mouse it is dragged at once, with a finger after a rest. `onLand`: it is let go over
 * something that takes it. `onRest`: a finger lifted it and let go where it was, which is how it asks for a menu.
 */
export function hold(
  event: Press<HTMLElement>,
  take: () => Files,
  onLand: (held: Held, target: Target) => void,
  onRest: (at: Point) => void,
): void {
  if (event.button === 0 && !event.ctrlKey) follows(event, take, onLand, onRest)
}

/** Files that are dragged already, such as out of a picture of a screen, by a mouse that is down. */
export const goOnHolding = (mouse: PointerEvent, files: Files, onLand: (held: Held, target: Target) => void): void =>
  follows(mouse, () => files, onLand)

/** `onRest` undefined: they are lifted already. */
function follows(
  event: Pick<PointerEvent, "clientX" | "clientY" | "pointerId" | "pointerType">,
  take: () => Files,
  onLand: (held: Held, target: Target) => void,
  onRest?: (at: Point) => void,
): void {
  if (isHolding()) return
  const { clientX, clientY, pointerId } = event
  const isMouse = event.pointerType === "mouse"
  let taken: ReturnType<typeof take> | undefined
  /** With this key they are copied on their own computer too, as in the Finder and the Explorer. */
  let copies = false
  const now = (): Files => ({ ...taken!, held: { ...taken!.held, ...(copies && { copies }) } })
  let hasMoved = onRest === undefined
  let frame = 0
  let taker: Taker | undefined
  let opening: { key: string; since: number } | undefined

  const goTo = (next: Taker | undefined) => {
    if (taker !== next) taker?.leave()
    taker = next
  }
  const look = () => {
    const found = find(now())
    const { element, over, target } = found ?? {}
    goTo(over?.can && typeof target === "object" && "land" in target ? target : undefined)
    taker?.over(now(), { ...at })
    scrollNear(element?.closest<HTMLElement>("[data-scrolls]"), at.y)
    const { tab, session, drop, dropOpens } = element?.dataset ?? {}
    const opened = tab ?? session
    const opens = opened !== undefined ? "click" : (dropOpens as "click" | undefined)
    const key = opens && `${opened ?? drop}`
    if (key === undefined || !hasMoved) opening = undefined
    else if (opening?.key !== key) opening = { key, since: performance.now() }
    else if (performance.now() - opening.since > OPENS_MS) {
      // Not again and again while it stays there.
      opening.since = Number.POSITIVE_INFINITY
      element!.dispatchEvent(new MouseEvent(opens!, { bubbles: true, cancelable: true }))
    }
    if (!same(store.get(heldAtom)?.over, over)) store.set(heldAtom, { ...taken!, over })
    frame = requestAnimationFrame(look)
  }
  const lift = () => {
    taken = take()
    store.set(heldAtom, { ...taken, over: undefined })
    frame = requestAnimationFrame(look)
  }
  const rest = isMouse
    ? undefined
    : setTimeout(() => {
        navigator.vibrate?.(10)
        lift()
      }, LIFT_MS)

  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return
    // It was let go outside the window.
    if (isMouse && e.buttons === 0) return end()
    Object.assign(at, { x: e.clientX, y: e.clientY })
    copies = isMac() ? e.altKey : e.ctrlKey
    follow()
    if (Math.hypot(e.clientX - clientX, e.clientY - clientY) <= SLOP) return
    hasMoved = true
    if (taken) return
    if (isMouse) lift()
    else end()
  }
  const up = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return
    const held = taken && now()
    const found = held && hasMoved ? find(held) : undefined
    const wasLifted = taken !== undefined
    const target = hasMoved && found?.over?.can ? found.target : undefined
    // It has them now.
    if (typeof target === "object" && "land" in target) {
      goTo(target)
      taker = undefined
    }
    end()
    if (!wasLifted) return
    const lands = target && found
    if (target === "strip") strips.get(lands!.element)?.(held!)
    else if (target && "land" in target) target.land(held!, { ...at })
    else if (target) onLand(held!.held, target)
    // They are in its composer now, where the person says what they are for.
    if (lands?.element.dataset.session !== undefined) lands.element.click()
    hushClick()
    if (!hasMoved) onRest?.({ x: clientX, y: clientY })
  }
  const cancel = (e: PointerEvent) => e.pointerId === pointerId && end()
  const key = (e: KeyboardEvent) => {
    if (e.key === (isMac() ? "Alt" : "Control")) copies = e.type === "keydown"
    // What it is held over opens at once, as in the Finder.
    if (e.key === " " && taken && opening && e.type === "keydown") {
      opening.since = Math.min(opening.since, performance.now() - OPENS_MS)
      e.stopPropagation()
      e.preventDefault()
    }
    if (e.key !== "Escape" || !taken) return
    e.stopPropagation()
    e.preventDefault()
    end()
    hushRelease()
  }
  const end = () => {
    goTo(undefined)
    clearTimeout(rest)
    cancelAnimationFrame(frame)
    taken = undefined
    store.set(heldAtom, undefined)
    window.removeEventListener("pointermove", move)
    window.removeEventListener("pointerup", up)
    window.removeEventListener("pointercancel", cancel)
    window.removeEventListener("keydown", key, { capture: true })
    window.removeEventListener("keyup", key, { capture: true })
  }
  Object.assign(at, { x: clientX, y: clientY })
  window.addEventListener("pointermove", move)
  window.addEventListener("pointerup", up)
  window.addEventListener("pointercancel", cancel)
  window.addEventListener("keydown", key, { capture: true })
  window.addEventListener("keyup", key, { capture: true })
  if (hasMoved) lift()
}
