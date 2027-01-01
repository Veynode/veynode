import type { PointerEvent as Press } from "react"

import { isMac } from "../../../shell/shortcuts"
import type { Point } from "../carry"
import { type Chosen, NOTHING } from "./chosen"
import { hushClick, hushRelease, isHolding, scrollNear, SLOP } from "./held"

/** Where the items of a folder lie: all are as large as the first one. In px of what scrolls. */
export type Grid = { count: number; across: number; left: number; top: number; width: number; height: number }
type Area = { left: number; top: number; right: number; bottom: number }

/** Of a cell this much at each side is around its picture and its name: a band there has not reached it yet. */
const AROUND = { x: 0.18, y: 0.08 }

/** Which of them a band touches, also those that are not drawn as they are scrolled away. */
export function touched({ count, across, left, top, width, height }: Grid, area: Area): number[] {
  const around = across > 1 ? { x: AROUND.x * width, y: AROUND.y * height } : { x: 0, y: 0 }
  const spanOf = (from: number, to: number, size: number, gap: number, most: number) => {
    const first = Math.max(0, Math.floor((from + gap) / size))
    const last = Math.min(most - 1, Math.ceil((to - gap) / size) - 1)
    return { first, last }
  }
  const rows = spanOf(area.top - top, area.bottom - top, height, around.y, Math.ceil(count / across))
  const columns = spanOf(area.left - left, area.right - left, width, around.x, across)
  const found: number[] = []
  for (let row = rows.first; row <= rows.last; row++)
    for (let column = columns.first; column <= columns.last; column++) {
      const i = row * across + column
      if (i < count) found.push(i)
    }
  return found
}

/** `too`: besides what was chosen before. `turn`: and what was chosen is not any more. */
export type Adds = "only" | "too" | "turn"

/** What is chosen with a band over these. `isUp`: it goes up from where it began. */
export function chooseIn(before: Chosen, all: string[], hits: number[], adds: Adds, isUp: boolean): Chosen {
  // touched visits each hit once, in display order.
  let names = hits.map((i) => all[i]!)
  if (adds !== "only" && before.names.length) {
    const inside = new Set(names)
    const had = new Set(before.names)
    names = all.filter((name) => (inside.has(name) ? adds !== "turn" || !had.has(name) : had.has(name)))
  }
  if (names.length === 0) return { names }
  const ends = [names[0], names.at(-1)]
  const [from, last] = isUp ? ends.toReversed() : ends
  return { names, last, from }
}

/** The one a finger is at, by its place in the list: beside or past them the nearest. */
export function nearest({ count, across, left, top, width, height }: Grid, { x, y }: Point): number {
  const row = Math.max(0, Math.floor((y - top) / height))
  const column = Math.max(0, Math.min(across - 1, Math.floor((x - left) / width)))
  return Math.min(count - 1, row * across + column)
}

/** A finger went over the circles from one of these to another: all it passed are as the first one is by then. */
export function chooseOver(before: Chosen, all: string[], from: number, to: number): Chosen {
  const had = new Set(before.names)
  const takes = !had.has(all[from]!)
  const [first, last] = [Math.min(from, to), Math.max(from, to)]
  const names = all.filter((name, i) => (i >= first && i <= last ? takes : had.has(name)))
  return names.length === 0 ? NOTHING : { names, last: all[to], from: all[from] }
}

/** Whether a press is on the picture or the name of an item, and not on what is empty beside them. */
export function isOnFile({ target, clientX, clientY }: Press<HTMLElement>, item: Element, part?: "name"): boolean {
  if ((target as Element).closest("svg, img")) return part === undefined
  const name = item.querySelector("[data-part=name], [data-part=title]")
  if (!name) return part === undefined
  const text = document.createRange()
  text.selectNodeContents(name)
  const { right: end } = name.getBoundingClientRect()
  return [...text.getClientRects()].some(
    ({ left, right, top, bottom }) =>
      clientX >= left && clientX <= Math.min(right, end) && clientY >= top && clientY <= bottom,
  )
}

/** Whether a mouse pulls a band from here. What is chosen already is dragged by all of its row, as in the Finder. */
export function startsBand(event: Press<HTMLElement>): boolean {
  if (event.pointerType !== "mouse" || event.button !== 0 || (isMac() && event.ctrlKey) || isHolding()) return false
  const target = event.target as Element
  const item = target.closest("[data-name]")
  if (item) return !item.querySelector("[data-chosen], [data-pick]:hover") && !isOnFile(event, item)
  if (target.closest("button, [data-part=columns-head]")) return false
  // Its scroll bar.
  const { left, top } = target.getBoundingClientRect()
  return event.clientX - left < target.clientWidth && event.clientY - top < target.clientHeight
}

/** The names belong to the gesture. Which rows are drawn can change with every scroll. */
function gridReader(all: string[], across: number) {
  let places: Map<string, number> | undefined
  return (area: HTMLElement): Grid | undefined => {
    const list = area.querySelector("[data-part=list]")
    if (!list) return undefined
    if (!places) {
      places = new Map()
      for (let i = 0; i < all.length; i++) places.set(all[i]!, Math.floor(i / across))
    }
    const drawn = list.querySelectorAll<HTMLElement>("[data-name]")
    let one: { row: number; box: DOMRect } | undefined
    for (const item of drawn) {
      const row = places.get(item.dataset.name!)
      if (row !== undefined) {
        one = { row, box: item.getBoundingClientRect() }
        break
      }
    }
    if (!one) return undefined
    let height = one.box.height
    for (let i = drawn.length - 1; i >= 0; i--) {
      const item = drawn[i]!
      const row = places.get(item.dataset.name!)
      if (row !== undefined && row !== one.row) {
        height = (item.getBoundingClientRect().top - one.box.top) / (row - one.row)
        break
      }
    }
    const { left, top } = area.getBoundingClientRect()
    const box = list.getBoundingClientRect()
    return {
      count: all.length,
      across,
      left: box.left - left + area.scrollLeft,
      top: one.box.top - one.row * height - top + area.scrollTop,
      width: box.width / across,
      height,
    }
  }
}

/** `areaOf`: what scrolls, which may be another element by and by. `onBegin`: it is a drag, and no click. */
export type Over = {
  all: string[]
  before: Chosen
  across: number
  areaOf: () => HTMLElement | null | undefined
  onBegin: () => void
  onChoose: (to: Chosen) => void
}

/** A press beside the files: from there a band is pulled over those that are to be chosen. */
export function pullBand(event: Press<HTMLElement>, { all, before, across, areaOf, onBegin, onChoose }: Over): void {
  const { clientX, clientY, pointerId } = event
  const adds: Adds = event.metaKey || event.ctrlKey ? "turn" : event.shiftKey ? "too" : "only"
  const at: Point = { x: clientX, y: clientY }
  /** Where it began, in px of what scrolls. */
  let begun: Point | undefined
  let band: HTMLElement | undefined
  const readGrid = gridReader(all, across)
  let frame = 0
  let said: Chosen | undefined

  const inside = (area: HTMLElement): Point => {
    const { left, top } = area.getBoundingClientRect()
    return { x: at.x - left + area.scrollLeft, y: at.y - top + area.scrollTop }
  }
  const look = () => {
    frame = requestAnimationFrame(look)
    const area = areaOf()
    if (!area || !begun || !band) return
    scrollNear(area, at.y)
    if (band.parentElement !== area) area.append(band)
    const to = inside(area)
    // Without the band itself, which would make room for more and more of it.
    const clamp = (value: number, most: number) => Math.max(0, Math.min(most, value))
    const [x, y] = [clamp(to.x, area.clientWidth + area.scrollLeft), clamp(to.y, area.scrollHeight)]
    const box = {
      left: Math.min(begun.x, x),
      top: Math.min(begun.y, y),
      right: Math.max(begun.x, x),
      bottom: Math.max(begun.y, y),
    }
    const grid = readGrid(area)
    band.style.transform = `translate(${box.left}px, ${box.top}px)`
    band.style.width = `${box.right - box.left}px`
    band.style.height = `${box.bottom - box.top}px`
    if (!grid) return
    const next = chooseIn(before, all, touched(grid, box), adds, y < begun.y)
    const prior = said?.names
    if (
      prior &&
      next.last === said?.last &&
      next.names.length === prior.length &&
      next.names.every((name, i) => name === prior[i])
    )
      return
    said = next
    onChoose(next)
  }
  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return
    // It was let go outside the window.
    if (e.buttons === 0) return end()
    Object.assign(at, { x: e.clientX, y: e.clientY })
    if (begun || Math.hypot(at.x - clientX, at.y - clientY) <= SLOP) return
    const area = areaOf()
    if (!area) return end()
    const { x, y } = inside(area)
    begun = { x: x - at.x + clientX, y: y - at.y + clientY }
    band = document.createElement("div")
    band.dataset.part = "band"
    onBegin()
    look()
  }
  const up = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return
    if (begun) hushClick()
    end()
  }
  const key = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !begun) return
    e.stopPropagation()
    e.preventDefault()
    end()
    hushRelease()
    onChoose(before)
  }
  const end = () => {
    cancelAnimationFrame(frame)
    band?.remove()
    window.removeEventListener("pointermove", move)
    window.removeEventListener("pointerup", up)
    window.removeEventListener("pointercancel", end)
    window.removeEventListener("keydown", key, { capture: true })
  }
  window.addEventListener("pointermove", move)
  window.addEventListener("pointerup", up)
  window.addEventListener("pointercancel", end)
  window.addEventListener("keydown", key, { capture: true })
}

/**
 * A press on the circle of a file: drawn on over others it chooses them too, or none of them any more. A finger does so
 * once something is chosen; before that it scrolls the list.
 */
export function sweepOver(
  event: Press<HTMLElement>,
  name: string,
  { all, before, across, areaOf, onBegin, onChoose }: Over,
): void {
  const { clientX, clientY, pointerId, pointerType, button } = event
  const from = all.indexOf(name)
  if (from < 0 || button !== 0 || (pointerType !== "mouse" && before.names.length === 0)) return
  const at: Point = { x: clientX, y: clientY }
  const readGrid = gridReader(all, across)
  let frame = 0
  let reached = -1

  const look = () => {
    frame = requestAnimationFrame(look)
    const area = areaOf()
    if (!area) return
    scrollNear(area, at.y)
    const grid = readGrid(area)
    if (!grid) return
    const { left, top } = area.getBoundingClientRect()
    const to = nearest(grid, { x: at.x - left + area.scrollLeft, y: at.y - top + area.scrollTop })
    if (to === reached) return
    reached = to
    onChoose(chooseOver(before, all, from, to))
  }
  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return
    if (e.buttons === 0) return end()
    Object.assign(at, { x: e.clientX, y: e.clientY })
    if (frame !== 0 || Math.hypot(at.x - clientX, at.y - clientY) <= SLOP) return
    // The circle it began on goes once it is scrolled away, and would take the finger with it.
    areaOf()?.setPointerCapture(pointerId)
    onBegin()
    look()
  }
  const up = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return
    if (frame !== 0) hushClick()
    end()
  }
  const end = () => {
    cancelAnimationFrame(frame)
    window.removeEventListener("pointermove", move)
    window.removeEventListener("pointerup", up)
    window.removeEventListener("pointercancel", end)
  }
  window.addEventListener("pointermove", move)
  window.addEventListener("pointerup", up)
  window.addEventListener("pointercancel", end)
}
