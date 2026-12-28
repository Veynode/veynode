import { duration, ease } from "@veynode/ui"
import { Component, type ReactNode, type RefObject } from "react"

import { animate, curve, slide, still } from "./use-glide"

type FromWaitingProps = {
  area: RefObject<HTMLElement | null>
  /** What waits, and the rows: with another one of these something may have gone from the one to the other. */
  foot: ReactNode
  rows: readonly { id: string }[]
}

type Place = { x: number; y: number }
type Places = ReadonlyMap<string, Place>

/**
 * What waited under the talk becomes a row. Until then it stood still on the screen while the talk glided, and the row
 * goes with the talk: it begins where it was seen last, or it would drop by what is left of the glide.
 *
 * A class, as only that is asked just before the page changes.
 */
export class FromWaiting extends Component<FromWaitingProps> {
  /** Those that waited as one of them came just now, and where they were seen. */
  #moved = new Map<string, { was: Place; came?: boolean; glide?: Animation | undefined }>()
  /** Where those that wait were in the last frame, once something changed after it. */
  #seen = new Map<string, Place>()
  #watch: MutationObserver | undefined
  #frame = 0

  override getSnapshotBeforeUpdate(): Places | null {
    const waits = this.props.area.current?.querySelectorAll<HTMLElement>('[data-slot="waiting-prompts"] [data-row]')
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
    if (!places || !area || still()) return
    if (!this.props.rows.some(({ id }) => places.has(id) && !this.#moved.get(id)?.came)) return
    // Those that wait on are pushed down by the one that came, and may be the next in a moment.
    for (const [id, was] of places) if (!this.#moved.has(id)) this.#moved.set(id, { was })
    this.#place()
    // Until a frame with them was painted the list may place its rows anew: as the next one comes, and once it has
    // measured them, which is after the last moment that a frame could be asked for.
    this.#watch ??= new MutationObserver(this.#place)
    this.#watch.observe(area, { childList: true, subtree: true, attributeFilter: ["style"] })
    cancelAnimationFrame(this.#frame)
    this.#frame = requestAnimationFrame(() => (this.#frame = requestAnimationFrame(this.#leave)))
  }

  override componentWillUnmount() {
    cancelAnimationFrame(this.#frame)
    this.#leave()
  }

  #leave = () => {
    this.#watch?.disconnect()
    this.#moved.clear()
  }

  #place = () => {
    for (const [id, one] of this.#moved) {
      one.glide?.cancel()
      const area = this.props.area.current
      const name = `[data-row="${CSS.escape(id)}"]`
      const came = area?.querySelector(`[role="listitem"] ${name}`)
      one.came = Boolean(came)
      const row = came ?? area?.querySelector(name)
      const now = row && placeOf(row)
      const [x, y] = now ? [one.was.x - now.x, one.was.y - now.y] : [0, 0]
      one.glide =
        row && Math.hypot(x, y) >= 1
          ? animate(row, slide(`${x}px ${y}px`, curve(ease.out)), { ms: duration.glide * 1000 })
          : undefined
    }
  }

  override render() {
    return null
  }
}

/** Of what was said: it may still be on its way out of the composer. The air above it is another one in the talk. */
const placeOf = (row: Element): Place =>
  (
    row.querySelector('[data-slot="bubble"]') ??
    row.querySelector('[data-slot="message"]') ??
    row
  ).getBoundingClientRect()
