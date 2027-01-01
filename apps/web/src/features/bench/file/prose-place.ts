import { type RefObject, useLayoutEffect } from "react"

/** Where each text was left, for as long as this page is there: at which of its parts, and how far that is from the top. */
const left = new Map<string, { part: number; top: number }>()

const PARTS = ":is(h1, h2, h3, h4, h5, h6, p, li, pre, tr)"

/** A list item ends after its children. Search only the outer boxes, keeping the original
 * indices for restoring the position, even after a change in width. */
function partsOf(view: Element) {
  const parts = view.querySelectorAll(PARTS)
  const outer: number[] = []
  let last: Element | undefined
  parts.forEach((part, index) => {
    if (last?.contains(part)) return
    outer.push(index)
    last = part
  })
  return { parts, outer }
}

/** The first block still below the top. Read live boxes: pictures and fonts can move them. */
function firstBelow({ parts, outer }: ReturnType<typeof partsOf>, top: number) {
  let from = 0
  let to = outer.length
  while (from < to) {
    const mid = Math.floor((from + to) / 2)
    const box = parts[outer[mid]!]!.getBoundingClientRect()
    // Closed details and other hidden HTML can interrupt the order of the boxes.
    if (!box.height && !box.width) {
      for (let i = 0; i < parts.length; i++) if (parts[i]!.getBoundingClientRect().bottom > top) return i
      return -1
    }
    if (box.bottom > top) to = mid
    else from = mid + 1
  }
  return outer[from] ?? -1
}

/** A text drawn as what it means opens again where it was left, also in a layout of another width. */
export function useProsePlace(id: string, areaRef: RefObject<HTMLElement | null>, isShown: boolean) {
  useLayoutEffect(() => {
    const view = areaRef.current
    if (!view || !isShown) return
    const topOf = (part: Element) => part.getBoundingClientRect().top - view.getBoundingClientRect().top
    const before = left.get(id)
    const at = before && view.querySelectorAll(PARTS)[before.part]
    // The area may have been scrolled by what was in it before.
    if (at) view.scrollTop += topOf(at) - before.top
    else view.scrollTop = 0
    let index: ReturnType<typeof partsOf> | undefined
    const changes = new MutationObserver(() => {
      index = undefined
    })
    changes.observe(view, { childList: true, subtree: true })
    const note = () => {
      // Hidden, all of them are at the top.
      if (view.clientHeight === 0) return
      if (view.scrollTop <= 0) return left.delete(id)
      index ??= partsOf(view)
      const top = view.getBoundingClientRect().top
      const part = firstBelow(index, top)
      if (part < 0) left.delete(id)
      else left.set(id, { part, top: index.parts[part]!.getBoundingClientRect().top - top })
    }
    // A glide may still go on as it leaves, when its parts are gone already.
    let next = 0
    const noteSoon = () => {
      next ||= requestAnimationFrame(() => {
        next = 0
        note()
      })
    }
    view.addEventListener("scroll", noteSoon)
    return () => {
      changes.disconnect()
      view.removeEventListener("scroll", noteSoon)
      cancelAnimationFrame(next)
      // What comes in its stead in the same area begins at its top, unless it has a place of its own.
      view.scrollTop = 0
    }
  }, [id, areaRef, isShown])
}
