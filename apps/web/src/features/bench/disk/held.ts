import { atom, getDefaultStore } from "jotai"
import type { PointerEvent as Press } from "react"

import { isMac } from "../../../shell/shortcuts"
import { type Box, type Point } from "../carry"
import { tell } from "../../../shell/tell"
import { dragBack, dragOut, dragSoon, goesOut, saysOf, saysOfChat, saysOfStrip } from "./transfer"
import { bagOf, topsOf } from "./outside"
import { type Held, OUTSIDE, type Spot } from "./where"

export type Target = { spot: Spot } | { chat: string }
/**
 * What is held. `folders`: those of its paths that are one. `isDrawn`: the browser or the
 * system draws it, and the page still has to hear what is dragged through it.
 */
export type Files = { held: Held; folders: string[]; isDrawn?: true }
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
export const isHeldAtom = atom((get) => get(heldAtom) !== undefined)
/** The computer they are on. */
export const heldFromAtom = atom((get) => get(heldAtom)?.held.from)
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
  /** As a row of a list, and not as a screen, which has to be seen through it. */
  isRow?: true
}
const takers = new WeakMap<HTMLElement, Taker>()
/** For an element that has `data-takes`. */
export function takesAt(element: HTMLElement | null, taker: Taker): void {
  if (element) takers.set(element, taker)
}

const returns = new WeakMap<HTMLElement, () => (() => void) | undefined>()
/**
 * For what goes to another folder when files are held over one, with `data-returns`: what `keep` answers with brings it
 * back to where it was, if they are not let go in there in the end, as in the Finder.
 */
export function returnsAt(element: HTMLElement | null, keep: () => (() => void) | undefined): void {
  if (element) returns.set(element, keep)
}

const TAKES = "[data-drop], [data-tab], [data-strip], [data-chat], [data-session], [data-takes]"
/** Whether files that are held there are over something that may take them, and that is not in `from`. */
export function isOverTaker(x: number, y: number, from: Element | null): boolean {
  const under = document.elementFromPoint(x, y)
  return under?.closest(TAKES) != null && !from?.contains(under)
}

type Found = { under: Element; element?: HTMLElement; target?: Target | "strip" | Taker; over?: Over }
function find(files: Files): Found | undefined {
  const { held, folders } = files
  const under = document.elementsFromPoint(at.x, at.y).find((one) => !layer?.contains(one))
  if (!under) return undefined
  const element = under.closest<HTMLElement>(TAKES)
  if (!element) return { under }
  const { drop, session, strip, dropLook, takes } = element.dataset
  const taker = takes === undefined ? undefined : takers.get(element)
  // Of the row of a chat in the sidebar, or of the chat itself.
  const chat = session ?? element.dataset.chat
  const isStrip = drop === undefined && strip !== undefined
  if (drop === undefined && chat === undefined && !isStrip && !taker) return { under, element }
  // There may be a line break in the name of a folder, too.
  const [on = "", ...path] = (drop ?? "").split("\n")
  const target =
    taker ?? (isStrip ? "strip" : drop === undefined ? { chat: chat! } : { spot: { on, path: path.join("\n") } })
  const says =
    target === "strip"
      ? saysOfStrip(held, folders, strip || undefined)
      : "land" in target
        ? target.says(files)
        : "chat" in target
          ? saysOfChat(held, target.chat, folders)
          : saysOf(held, target.spot)
  if (!says) return { under, element }
  const { left, top, width, height } = element.getBoundingClientRect()
  const over: Over = {
    ...says,
    key: drop ?? chat ?? (taker ? `takes ${takes}` : `strip ${strip}`),
    box: { left, top, width, height },
    look:
      taker && !taker.isRow
        ? "screen"
        : taker || dropLook === "row" || session !== undefined || isStrip
          ? "row"
          : "room",
  }
  return { under, element, target, over }
}

/** How far something goes on with this frame where the pointer is so near one of its ends, or past it. */
function pull(at: number, start: number, end: number): number {
  const [back, on] = [start + EDGE - at, at - (end - EDGE)]
  const by = back > 0 ? -back : Math.max(0, on)
  return Math.max(-1, Math.min(1, by / EDGE)) * FASTEST
}

/** The list under it goes on where it is held near an edge. */
export function scrollNear(list: HTMLElement | null | undefined, y: number): void {
  if (!list) return
  const { top, bottom } = list.getBoundingClientRect()
  // What floats over its foot.
  const under = Number.parseFloat(getComputedStyle(list).scrollPaddingBottom) || 0
  const by = pull(y, top, bottom - under)
  if (by !== 0) list.scrollTop += by
}
/** The same for what scrolls sideways, such as the columns. */
function scrollAside(row: HTMLElement | null | undefined, x: number): void {
  if (!row) return
  const { left, right } = row.getBoundingClientRect()
  const by = pull(x, left, right)
  if (by !== 0) row.scrollLeft += by
}

/** With these keys the person says what is to become of them, as in the Finder and the Explorer. */
type How = Pick<Held, "copies" | "moves">
type Keys = { altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }
const howBy = ({ altKey, ctrlKey, metaKey, shiftKey }: Keys): How =>
  (isMac() ? altKey : ctrlKey) ? { copies: true } : (isMac() ? metaKey : shiftKey) ? { moves: true } : {}

function same(a: Over | undefined, b: Over | undefined): boolean {
  if (!a || !b) return a === b
  return (
    a.key === b.key &&
    a.look === b.look &&
    a.says === b.says &&
    a.can === b.can &&
    a.isDrawn === b.isDrawn &&
    a.box.left === b.box.left &&
    a.box.top === b.box.top &&
    a.box.width === b.box.width &&
    a.box.height === b.box.height
  )
}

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
  onRest: (at: Point, on: Element) => void,
): void {
  if (event.button !== 0 || event.ctrlKey) return
  // Not what is there once it leaves: that is still the layer that the files are drawn on.
  const on = event.target as Element
  follows(event, take, onLand, (at) => onRest(at, on))
}

/** A finger rested there, on this: it gets the menu that a mouse has with its other button. */
export const askMenu = ({ x: clientX, y: clientY }: Point, on: Element) =>
  on.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX, clientY }))

/**
 * Files that are dragged already, such as out of a picture of a screen, by a mouse that is down. `onOut`: they were let go
 * outside the window, and the system had not taken them over.
 */
export const goOnHolding = (
  mouse: PointerEvent,
  files: Files,
  onLand: (held: Held, target: Target) => void,
  onOut: (held: Held) => void,
): void => follows(mouse, () => files, onLand, undefined, onOut)

/** Looks with each frame what the files are over, as long as they are held: says it, scrolls there, and opens what opens. */
function seeking(now: () => Files, mayOpen: () => boolean) {
  let frame = 0
  let taker: Taker | undefined
  let opening: { key: string; since: number } | undefined
  /** What has gone elsewhere under them, and how it comes back. */
  const gone = new Map<HTMLElement, () => void>()
  let landed: HTMLElement | undefined

  const goTo = (next: Taker | undefined) => {
    if (taker !== next) taker?.leave()
    taker = next
  }
  const look = () => {
    const files = now()
    const { under, element, over, target } = find(files) ?? {}
    goTo(over?.can && typeof target === "object" && "land" in target ? target : undefined)
    taker?.over(files, { ...at })
    scrollNear(under?.closest<HTMLElement>("[data-scrolls]"), at.y)
    scrollAside(under?.closest<HTMLElement>("[data-scrolls-aside]"), at.x)
    const { tab, session, drop, dropOpens } = element?.dataset ?? {}
    const opened = tab ?? session
    const opens = opened !== undefined ? "click" : (dropOpens as "click" | undefined)
    const key = opens && `${opened ?? drop}`
    if (key === undefined || !mayOpen()) opening = undefined
    else if (opening?.key !== key) opening = { key, since: performance.now() }
    else if (performance.now() - opening.since > OPENS_MS) {
      // Not again and again while it stays there.
      opening.since = Number.POSITIVE_INFINITY
      const room = element!.closest<HTMLElement>("[data-returns]")
      const back = room && !gone.has(room) ? returns.get(room)?.() : undefined
      if (room && back) gone.set(room, back)
      element!.dispatchEvent(new MouseEvent(opens!, { bubbles: true, cancelable: true }))
    }
    if (!same(store.get(heldAtom)?.over, over)) store.set(heldAtom, { ...files, over })
    frame = requestAnimationFrame(look)
  }
  return {
    begin: () => {
      store.set(heldAtom, { ...now(), over: undefined })
      frame = requestAnimationFrame(look)
    },
    /** What they are over opens at once. False: that does not open. */
    hurry: () => {
      if (opening) opening.since = Math.min(opening.since, performance.now() - OPENS_MS)
      return opening !== undefined
    },
    /** What takes them where they are let go. */
    landing: () => {
      const found = find(now())
      if (!found?.element || !found.target || !found.over?.can) return undefined
      const { element, target } = found
      if (typeof target === "object" && "spot" in target) landed = element
      // It has them now.
      if (typeof target === "object" && "land" in target) {
        goTo(target)
        taker = undefined
      }
      return { element, target }
    },
    end: () => {
      goTo(undefined)
      cancelAnimationFrame(frame)
      store.set(heldAtom, undefined)
      for (const [room, back] of gone) if (!landed || !room.contains(landed)) back()
      gone.clear()
    },
  }
}

type OnLand = (held: Held, target: Target) => void
function giveTo(target: Target | "strip" | Taker, element: HTMLElement, files: Files, where: Point, onLand: OnLand) {
  if (target === "strip") strips.get(element)?.(files)
  else if ("land" in target) target.land(files, where)
  else onLand(files.held, target)
}

/** The mouse is outside the window, which hears of it only while it is down. */
export const isOutside = ({ clientX: x, clientY: y }: Pick<MouseEvent, "clientX" | "clientY">) =>
  x < 0 || y < 0 || x >= innerWidth || y >= innerHeight

/** What the person dragged out of the window, until it is let go. `end`: the page holds it no more itself. */
let out: { files: Files; end: () => void } | undefined

/** The system drags them on. If it does not, the page goes on holding them, or it was too late: `missed`. */
function handOver(files: Files, end: () => void, missed: () => void): void {
  const mine = { files, end }
  out = mine
  dragOut(files.held, files.folders)
    .then(
      (isLifted) => (isLifted ? end() : missed()),
      (error: Error) => {
        end()
        tell(error)
      },
    )
    .finally(() => {
      if (out === mine) out = undefined
    })
}

/** A browser says again and again that they are still there. One that they left for an App in the page says nothing. */
const GONE_MS = 600

/**
 * Files that are dragged into the window from the computer it is on. The browser draws them, and what they are it says
 * only when they are let go. Those over a chat are its own (`useDroppedFiles`). What was dragged out of this window and
 * comes back is known, and goes anywhere it could before. It answers with what ends it.
 */
export function takeFromOutside(onLand: OnLand): () => void {
  let files: Files | undefined
  let seeks: ReturnType<typeof seeking> | undefined
  let gone: ReturnType<typeof setTimeout> | undefined
  let how: How = {}
  /** `isLeft`: they were not let go here. */
  const end = (isLeft: boolean) => {
    clearTimeout(gone)
    seeks?.end()
    if (files && isLeft && out) dragBack(false)
    files = seeks = undefined
  }
  const listening = new AbortController()
  const on = (
    type: "dragenter" | "dragover" | "dragleave" | "drop",
    hear: (event: DragEvent, dropped: DataTransfer) => void,
  ) =>
    window.addEventListener(
      type,
      (event) => {
        const { dataTransfer } = event
        if (!dataTransfer?.types.includes("Files")) return
        Object.assign(at, { x: event.clientX, y: event.clientY })
        hear(event, dataTransfer)
      },
      { capture: true, signal: listening.signal },
    )
  const now = (): Files => ({ ...files!, held: { ...files!.held, ...how } })
  const take = (event: DragEvent) => {
    event.preventDefault()
    event.stopPropagation()
  }
  const over = (event: DragEvent, dropped: DataTransfer) => {
    how = howBy(event)
    if (!files && out) {
      const { held, ...rest } = out.files
      out.end()
      dragBack(true)
      files = { ...rest, held, isDrawn: true }
      seeks = seeking(now, () => true)
      seeks.begin()
    } else if (!files) {
      if (isHolding()) return
      // Safari says none of them yet.
      const count = Math.max(1, [...dropped.items].filter(({ kind }) => kind === "file").length)
      files = {
        held: { from: OUTSIDE, paths: Array.from({ length: count }, () => "") },
        folders: [],
        isDrawn: true,
      }
      seeks = seeking(now, () => true)
      seeks.begin()
    }
    follow()
    clearTimeout(gone)
    gone = setTimeout(end, GONE_MS, true)
    if (!find(now())?.over?.can) return
    take(event)
    dropped.dropEffect = "copy"
  }
  on("dragenter", over)
  on("dragover", over)
  on("dragleave", ({ clientX: x, clientY: y }) => {
    if (x <= 0 || y <= 0 || x >= innerWidth || y >= innerHeight) end(true)
  })
  on("drop", (event, dropped) => {
    const lands = seeks?.landing()
    if (lands) {
      take(event)
      const where = { ...at }
      // By now it may have been heard that they were let go.
      if (now().held.from !== OUTSIDE) {
        giveTo(lands.target, lands.element, now(), where, onLand)
        if (lands.element.dataset.session !== undefined) lands.element.click()
      } else
        bagOf(dropped).then((bag) => {
          const paths = topsOf(bag)
          const folders = bag.items.filter(({ folder }) => folder).map(({ path }) => path)
          if (paths.length > 0)
            giveTo(lands.target, lands.element, { held: { from: OUTSIDE, paths, bag }, folders }, where, onLand)
        }, tell)
    }
    end(false)
  })
  return () => {
    listening.abort()
    end(true)
  }
}

/** `onRest` undefined: they are lifted already. `onOut` as in `goOnHolding`. */
function follows(
  event: Pick<PointerEvent, "clientX" | "clientY" | "pointerId" | "pointerType">,
  take: () => Files,
  onLand: (held: Held, target: Target) => void,
  onRest?: (at: Point) => void,
  onOut?: (held: Held) => void,
): void {
  if (isHolding()) return
  const { clientX, clientY, pointerId } = event
  const isMouse = event.pointerType === "mouse"
  let taken: ReturnType<typeof take> | undefined
  let how: How = {}
  const now = (): Files => ({ ...taken!, held: { ...taken!.held, ...how } })
  let hasMoved = onRest === undefined
  let isOut = false
  /** What was let go outside while the system was to take it over. */
  let dropped: Held | undefined
  const seeks = seeking(now, () => hasMoved)

  const lift = () => {
    taken = take()
    seeks.begin()
    if (isMouse) dragSoon(taken.held)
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
    how = howBy(e)
    follow()
    if (Math.hypot(e.clientX - clientX, e.clientY - clientY) <= SLOP) return
    hasMoved = true
    if (!taken) return isMouse ? lift() : end()
    const wasOut = isOut
    isOut = isOutside(e)
    if (isOut && !wasOut) leave()
  }
  const leave = () => {
    if (isMouse && taken && !out && goesOut(taken.held)) handOver(taken, end, () => dropped && onOut?.(dropped))
  }
  const up = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return
    const held = taken && now()
    // Let go in here before the system had them. Outside it is told of that too, and there an app may take them.
    const isMine = out !== undefined && out.files === taken && !isOutside(e)
    const lands = held && hasMoved ? seeks.landing() : undefined
    end()
    if (!held) return
    if (isMine) dragBack(true)
    if (isMouse && isOutside(e)) {
      if (out) dropped = held.held
      else onOut?.(held.held)
    }
    if (lands) giveTo(lands.target, lands.element, held, { ...at }, onLand)
    // They are in its composer now, where the person says what they are for.
    if (lands?.element.dataset.session !== undefined) lands.element.click()
    hushClick()
    if (!hasMoved) onRest?.({ x: clientX, y: clientY })
  }
  const cancel = (e: PointerEvent) => e.pointerId === pointerId && end()
  // Else the browser would take the finger to scroll with, and with it what it holds.
  const still = (e: TouchEvent) => void (taken && e.cancelable && e.preventDefault())
  // Nor is one that rests for Chrome's own menu on Android, or for the nearest text that can be selected, wherever that
  // is: it is taken away for both. Our menu comes once it leaves.
  const rests = (e: Event) => {
    if (!e.isTrusted) return
    e.preventDefault()
    e.stopPropagation()
  }
  const key = (e: KeyboardEvent) => {
    if (/^(Alt|Control|Meta|Shift)$/.test(e.key)) how = howBy(e)
    // What it is held over opens at once, as in the Finder.
    if (e.key === " " && taken && e.type === "keydown" && seeks.hurry()) {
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
    clearTimeout(rest)
    seeks.end()
    taken = undefined
    window.removeEventListener("pointermove", move)
    window.removeEventListener("pointerup", up)
    window.removeEventListener("pointercancel", cancel)
    window.removeEventListener("touchmove", still)
    window.removeEventListener("contextmenu", rests, { capture: true })
    window.removeEventListener("selectstart", rests, { capture: true })
    window.removeEventListener("keydown", key, { capture: true })
    window.removeEventListener("keyup", key, { capture: true })
  }
  Object.assign(at, { x: clientX, y: clientY })
  window.addEventListener("pointermove", move)
  window.addEventListener("pointerup", up)
  window.addEventListener("pointercancel", cancel)
  if (!isMouse) {
    window.addEventListener("touchmove", still, { passive: false })
    window.addEventListener("contextmenu", rests, { capture: true })
    window.addEventListener("selectstart", rests, { capture: true })
  }
  window.addEventListener("keydown", key, { capture: true })
  window.addEventListener("keyup", key, { capture: true })
  if (!hasMoved) return
  lift()
  isOut = isOutside(event)
  if (isOut) leave()
}
