import { type RefObject, useEffect } from "react"

import { type ReadAt, readsAt, readsNoMore, takeReadBefore } from "./store"

/** So long after the last step of a scroll it rests. */
const RESTS_MS = 200
/** Texts that take longer than this come to somebody who has begun to read elsewhere. */
const WAITS_MS = 10_000
const MOVES = ["pointerdown", "wheel", "keydown", "touchstart"] as const

const stretchesIn = (file: Element) => [...file.querySelectorAll<HTMLElement>('[data-slot="stretch"]')]

/** Which line of a stretch is at a height of the screen, and back. Away from the view its lines are one text. */
function linesOf(stretch: HTMLElement) {
  const from = Number(stretch.dataset["from"])
  const box = stretch.getBoundingClientRect()
  if (stretch.dataset["far"] === undefined) {
    const boxes = [...stretch.children].map((row) => row.getBoundingClientRect())
    const at = (y: number) => boxes.findIndex(({ bottom }) => bottom > y)
    return { from, box, count: boxes.length, at, topOf: (i: number) => boxes[i]?.top ?? box.top }
  }
  const count = (stretch.textContent.match(/\n/g)?.length ?? 0) + (stretch.textContent.endsWith("\n") ? 0 : 1)
  const high = box.height / count
  const at = (y: number) => Math.min(count - 1, Math.max(0, Math.floor((y - box.top) / high)))
  return { from, box, count, at, topOf: (i: number) => box.top + i * high }
}

function placeIn(area: HTMLElement, list: string): ReadAt | undefined {
  const start = area.getBoundingClientRect().top
  const file = [...area.querySelectorAll<HTMLElement>("[data-path]")].find(
    (one) => one.getBoundingClientRect().bottom > start,
  )
  if (!file) return undefined
  const path = file.dataset["path"]!
  const head = { list, path, line: undefined, top: file.getBoundingClientRect().top - start }
  if (head.top >= 0) return head
  const stretch = stretchesIn(file).find((one) => one.getBoundingClientRect().bottom > start)
  if (!stretch) return head
  const { from, at, topOf } = linesOf(stretch)
  const i = Math.max(0, at(start))
  return { list, path, line: from + i, top: topOf(i) - start }
}

/** Puts it back. False: its text is not here yet, or that of a file before it. */
function goTo(area: HTMLElement, { path, line, top }: ReadAt): boolean {
  const files = [...area.querySelectorAll<HTMLElement>("[data-path]")]
  const index = files.findIndex((one) => one.dataset["path"] === path)
  const file = files[index]
  if (!file || files.slice(0, index + 1).some((one) => one.querySelector("[data-reading]"))) return false
  let now = file.getBoundingClientRect().top
  const stretch =
    line === undefined ? undefined : stretchesIn(file).findLast((one) => Number(one.dataset["from"]) <= line)
  if (stretch) {
    const { from, count, topOf } = linesOf(stretch)
    now = topOf(Math.min(count - 1, line! - from))
  }
  area.scrollTop += now - area.getBoundingClientRect().top - top
  return true
}

/**
 * Keeps where the person reads in these files over a load of the page, which a browser needs when its frame gets another
 * place on the screen (`Kept` in store.ts). `list`: what they are of. `isHere`: they are drawn.
 */
export function useKeptPlace(ref: RefObject<HTMLElement | null>, list: string, isHere: boolean): void {
  useEffect(() => {
    const area = ref.current
    if (!isHere || !area) return
    const before = takeReadBefore(list)
    let resting: ReturnType<typeof setTimeout> | undefined
    const rest = () => {
      const at = placeIn(area, list)
      if (at) readsAt(at)
    }
    const onScroll = () => {
      // Until it is back there, what it is at is no place of the person's.
      if (waits) return
      clearTimeout(resting)
      resting = setTimeout(rest, RESTS_MS)
    }
    let waits = before !== undefined
    const stop = () => {
      waits = false
      clearTimeout(late)
      watch.disconnect()
      for (const name of MOVES) removeEventListener(name, stop, true)
    }
    const look = () => {
      if (waits && before && goTo(area, before)) stop()
    }
    const watch = new MutationObserver(look)
    const late = setTimeout(stop, before ? WAITS_MS : 0)
    if (before) {
      watch.observe(area, { childList: true, subtree: true })
      for (const name of MOVES) addEventListener(name, stop, { capture: true, passive: true })
      look()
    }
    area.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      stop()
      clearTimeout(resting)
      area.removeEventListener("scroll", onScroll)
      readsNoMore(list)
    }
  }, [ref, list, isHere])
}
