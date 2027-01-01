import { duration, ease } from "@veynode/ui"
import { Component, type ReactNode, type RefObject } from "react"

import { animate, curve, slide, still } from "./use-glide"

type FromWaitingProps = {
  area: RefObject<HTMLElement | null>
  /** What waits, and the rows: with another one of these something may have gone from the one to the other. */
  foot: ReactNode
  rows: readonly { id: string }[]
  /** What comes is the past: nobody sees anything go. */
  still: boolean
  /** The reader is at the end, or all of the talk is in view. */
  atEnd: boolean
}

type Place = { x: number; y: number }
type Places = ReadonlyMap<string, Place>

export const WAITING = '[data-slot="waiting-prompts"]'

/**
 * What waits under the talk stays where it was seen, or glides from there, also as it becomes a row: until then it
 * stands still on the screen while the talk glides, and would drop by what is left of that. In a talk that does not fill
 * the view it is pushed down by each thing that comes.
 *
 * A class, as only that is asked just before the page changes.
 */
export class FromWaiting extends Component<FromWaitingProps> {
  /** Where those that wait were in the last frame, once something changed after it. */
  #seen = new Map<string, Place>()
  /** The same, of those that are being placed. */
  #from = new Map<string, Place>()
  #watch: MutationObserver | undefined
  #frame = 0

  override getSnapshotBeforeUpdate(): Places | null {
    const waits = this.props.area.current?.querySelectorAll<HTMLElement>(`${WAITING} [data-row]`)
    if (!waits?.length) return null
    // Several come one by one before a frame is painted, and those that still wait move with each: nobody sees that.
    if (this.#seen.size === 0) requestAnimationFrame(() => this.#seen.clear())
    for (const row of waits) {
      const id = row.dataset.row ?? ""
      if (!this.#seen.has(id)) this.#seen.set(id, placeOf(row))
    }
    return this.#seen
  }

  override componentDidUpdate(_: FromWaitingProps, __: unknown, places: Places | null) {
    const area = this.props.area.current
    if (!places || !area || this.props.still || still()) return
    // Further up the text stays where it is for the reader, and what waits goes down with its end, or it would lie on that.
    if (!this.props.atEnd && ![...places.keys()].some((id) => rowOf(area, id))) return
    for (const [id, was] of places) if (!this.#from.has(id)) this.#from.set(id, was)
    this.#place()
    // Until a frame with them was painted the list may place its rows anew: as the next one comes, and once it has
    // measured them, which is after the last moment that a frame could be asked for.
    this.#watch ??= new MutationObserver(this.#place)
    this.#watch.observe(area, { childList: true, subtree: true, attributeFilter: ["style"] })
    cancelAnimationFrame(this.#frame)
    this.#frame = requestAnimationFrame(() => setTimeout(this.#leave))
  }

  override componentWillUnmount() {
    cancelAnimationFrame(this.#frame)
    this.#leave()
  }

  #leave = () => {
    this.#watch?.disconnect()
    this.#from.clear()
  }

  #place = () => {
    const placed = new Set<Element>()
    for (const [id, was] of this.#from) {
      const area = this.props.area.current
      const row = area && (rowOf(area, id) ?? area.querySelector(`${WAITING} ${named(id)}`))
      // Those that wait go together, with what is under them.
      const what = row?.closest(WAITING) ?? row
      if (!row || !what || placed.has(what)) continue
      placed.add(what)
      // One that was just sent is still on its way out of the composer: the others would take that way with it.
      if (what !== row && isFlying(what)) continue
      for (const glide of what.getAnimations()) glide.cancel()
      const now = placeOf(row)
      const [x, y] = [was.x - now.x, was.y - now.y]
      if (Math.hypot(x, y) >= 1) animate(what, slide(`${x}px ${y}px`, curve(ease.out)), { ms: duration.glide * 1000 })
    }
  }

  override render() {
    return null
  }
}

const named = (id: string) => `[data-row="${CSS.escape(id)}"]`
/** In the talk, once it does not wait any more. */
const rowOf = (area: Element, id: string) => area.querySelector(`[role="listitem"] ${named(id)}`)

/** Something in it is moved by a script, as `lift` does. What CSS moves, as a skeleton, stays in its place. */
const isFlying = (block: Element) =>
  block
    .getAnimations({ subtree: true })
    .some(
      ({ effect, constructor }) =>
        constructor === Animation && effect instanceof KeyframeEffect && effect.target !== block,
    )

/** Of what was said: it may still be on its way out of the composer. The air above it is another one in the talk. */
const placeOf = (row: Element): Place =>
  (
    row.querySelector('[data-slot="bubble"]') ??
    row.querySelector('[data-slot="message"]') ??
    row
  ).getBoundingClientRect()
