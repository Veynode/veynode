import { duration, ease } from "@veynode/ui"
import { Component, type ReactNode, type RefObject } from "react"

import { animate, curve, slide, still } from "./use-glide"

type FromWaitingProps = {
  area: RefObject<HTMLElement | null>
  /** What waits, and the rows: with another one of these something may have gone from the one to the other. */
  foot: ReactNode
  rows: readonly { id: string }[]
}

type Places = ReadonlyMap<string, number>

/**
 * What waited under the talk becomes a row. Until then it stood still on the screen while the talk glided, and the row
 * goes with the talk: it begins where it was seen last, or it would drop by what is left of the glide.
 *
 * A class, as only that is asked just before the page changes.
 */
export class FromWaiting extends Component<FromWaitingProps> {
  /** Those that came just now, and where they were seen. */
  #came = new Map<string, { was: number; glide?: Animation | undefined }>()
  #watch: MutationObserver | undefined
  #frame = 0

  override getSnapshotBeforeUpdate(): Places | null {
    const waits = this.props.area.current?.querySelectorAll<HTMLElement>('[data-slot="waiting-prompts"] [data-row]')
    return waits?.length ? new Map([...waits].map((row) => [row.dataset.row ?? "", topOf(row)])) : null
  }

  override componentDidUpdate(_: FromWaitingProps, __: unknown, places: Places | null) {
    const area = this.props.area.current
    if (!places || !area || still()) return
    const came = this.props.rows.filter(({ id }) => places.has(id) && !this.#came.has(id))
    if (came.length === 0) return
    for (const { id } of came) this.#came.set(id, { was: places.get(id) ?? 0 })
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
    this.#came.clear()
  }

  #place = () => {
    for (const [id, one] of this.#came) {
      one.glide?.cancel()
      const row = this.props.area.current?.querySelector(`[role="listitem"] [data-row="${CSS.escape(id)}"]`)
      const by = row ? one.was - topOf(row) : 0
      one.glide =
        row && Math.abs(by) >= 1
          ? animate(row, slide(`0 ${by}px`, curve(ease.out)), { ms: duration.glide * 1000 })
          : undefined
    }
  }

  override render() {
    return null
  }
}

/** Of the message itself: the air above it is another one in the talk. */
const topOf = (row: Element) => (row.querySelector('[data-slot="message"]') ?? row).getBoundingClientRect().top
